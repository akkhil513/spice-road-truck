package com.spiceroad.repository;

import com.spiceroad.config.SrtTables;
import com.spiceroad.model.SRTStaff;
import com.spiceroad.service.LockoutPolicy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.Delete;
import software.amazon.awssdk.services.dynamodb.model.DeleteItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.Put;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.QueryRequest;
import software.amazon.awssdk.services.dynamodb.model.ReturnValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItemsRequest;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;
import software.amazon.awssdk.services.dynamodb.model.Update;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Accounts, PIN lookups, sessions and lockout counters, all in the single table and all reached
 * by key (GetItem, or one Query on the STAFF partition). Never a Scan.
 *
 * <pre>
 *   STAFF   / staff-N      the account
 *   PIN     / &lt;hmac&gt;       points at the account; its existence makes every PIN unique
 *   SESSION / &lt;sha256&gt;     a signed-in screen; DynamoDB TTL removes it after expiresAt
 *   LOCKOUT / &lt;source ip&gt;  failed-attempt counter; DynamoDB TTL removes it after a day
 * </pre>
 */
@ApplicationScoped
public class SRTAuthRepository {

    public static final String PIN_PK = "PIN";
    public static final String SESSION_PK = "SESSION";
    public static final String LOCKOUT_PK = "LOCKOUT";

    /** Raised when a PIN is already used by another account. */
    public static class PinInUseException extends RuntimeException {
        public PinInUseException() {
            super("PIN already in use");
        }
    }

    /** A stored session: who it belongs to and when it stops being valid (epoch seconds). */
    public record SessionRow(String staffId, long expiresAt) {
    }

    @Inject
    DynamoDbClient db;

    @Inject
    SrtTables tables;

    // ── staff ────────────────────────────────────────────────────────────────────

    /** Next account id from the shared counter item: staff-1, staff-2, ... */
    public String nextStaffId() {
        var response = db.updateItem(UpdateItemRequest.builder()
                .tableName(tables.table())
                .key(key("COUNTER", "staff-counter"))
                .updateExpression("ADD #count :one")
                .expressionAttributeNames(Map.of("#count", "count"))
                .expressionAttributeValues(Map.of(":one", n(1)))
                .returnValues(ReturnValue.UPDATED_NEW)
                .build());
        return "staff-" + response.attributes().get("count").n();
    }

    public SRTStaff getStaff(String id) {
        Map<String, AttributeValue> item = getItem(SRTStaff.PK, id);
        return item == null ? null : fromItem(item);
    }

    /** Every account, by id. A restaurant has a few dozen at most, so a full read of the partition is small. */
    public List<SRTStaff> listStaff() {
        List<SRTStaff> result = new ArrayList<>();
        for (var page : db.queryPaginator(QueryRequest.builder()
                .tableName(tables.table())
                .keyConditionExpression("pk = :pk")
                .expressionAttributeValues(Map.of(":pk", s(SRTStaff.PK)))
                .consistentRead(true)
                .build())) {
            page.items().forEach(item -> result.add(fromItem(item)));
        }
        result.sort(Comparator.comparingInt((SRTStaff st) -> idNumber(st.getId())));
        return result;
    }

    /** The account that owns this PIN hash, or null. */
    public SRTStaff findByPinKey(String pinKey) {
        Map<String, AttributeValue> pin = getItem(PIN_PK, pinKey);
        if (pin == null || !pin.containsKey("staffId")) {
            return null;
        }
        return getStaff(pin.get("staffId").s());
    }

    /** Saves a new account and claims its PIN in one transaction. */
    public void createStaff(SRTStaff staff) {
        try {
            db.transactWriteItems(TransactWriteItemsRequest.builder().transactItems(
                    putIfAbsent(toItem(staff)),
                    putIfAbsent(pinItem(staff.getPinKey(), staff.getId()))).build());
        } catch (TransactionCanceledException e) {
            throw translate(e, 1);
        }
    }

    /** Replaces an account's details (not its PIN). Returns false if the account no longer exists. */
    public boolean replaceStaff(SRTStaff staff) {
        try {
            db.putItem(PutItemRequest.builder()
                    .tableName(tables.table())
                    .item(toItem(staff))
                    .conditionExpression("attribute_exists(pk)")
                    .build());
            return true;
        } catch (software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException e) {
            return false;
        }
    }

    /** Moves an account to a new PIN: frees the old one, claims the new one, updates the account. */
    public void changePin(String staffId, String oldPinKey, String newPinKey) {
        String table = tables.table();
        try {
            db.transactWriteItems(TransactWriteItemsRequest.builder().transactItems(
                    TransactWriteItem.builder().delete(Delete.builder()
                            .tableName(table).key(key(PIN_PK, oldPinKey))
                            .conditionExpression("attribute_exists(pk)").build()).build(),
                    putIfAbsent(pinItem(newPinKey, staffId)),
                    TransactWriteItem.builder().update(Update.builder()
                            .tableName(table).key(key(SRTStaff.PK, staffId))
                            .updateExpression("SET pinKey = :new")
                            .conditionExpression("pinKey = :old")
                            .expressionAttributeValues(Map.of(":new", s(newPinKey), ":old", s(oldPinKey)))
                            .build()).build()).build());
        } catch (TransactionCanceledException e) {
            throw translate(e, 1);
        }
    }

    /** Removes an account and frees its PIN. Its sessions stop working at the next request. */
    public void deleteStaff(SRTStaff staff) {
        String table = tables.table();
        db.transactWriteItems(TransactWriteItemsRequest.builder().transactItems(
                TransactWriteItem.builder().delete(Delete.builder()
                        .tableName(table).key(key(SRTStaff.PK, staff.getId())).build()).build(),
                TransactWriteItem.builder().delete(Delete.builder()
                        .tableName(table).key(key(PIN_PK, staff.getPinKey())).build()).build()).build());
    }

    // ── sessions ─────────────────────────────────────────────────────────────────

    public void putSession(String tokenKey, String staffId, long createdAt, long expiresAt) {
        Map<String, AttributeValue> item = key(SESSION_PK, tokenKey);
        item.put("staffId", s(staffId));
        item.put("createdAt", n(createdAt));
        item.put("expiresAt", n(expiresAt));
        db.putItem(PutItemRequest.builder().tableName(tables.table()).item(item).build());
    }

    public SessionRow getSession(String tokenKey) {
        Map<String, AttributeValue> item = getItem(SESSION_PK, tokenKey);
        if (item == null || !item.containsKey("staffId") || !item.containsKey("expiresAt")) {
            return null;
        }
        return new SessionRow(item.get("staffId").s(), Long.parseLong(item.get("expiresAt").n()));
    }

    public void deleteSession(String tokenKey) {
        db.deleteItem(DeleteItemRequest.builder().tableName(tables.table()).key(key(SESSION_PK, tokenKey)).build());
    }

    // ── lockout ──────────────────────────────────────────────────────────────────

    public LockoutPolicy.State getLockout(String source) {
        Map<String, AttributeValue> item = getItem(LOCKOUT_PK, source);
        return item == null ? LockoutPolicy.State.CLEAN : lockoutFrom(item);
    }

    /** Counts one failed attempt atomically and returns the new state. */
    public LockoutPolicy.State addFailure(String source, long nowEpoch) {
        var response = db.updateItem(UpdateItemRequest.builder()
                .tableName(tables.table())
                .key(key(LOCKOUT_PK, source))
                .updateExpression("SET expiresAt = :exp ADD failures :one")
                .expressionAttributeValues(Map.of(
                        ":exp", n(nowEpoch + LockoutPolicy.RECORD_TTL_SECONDS),
                        ":one", n(1)))
                .returnValues(ReturnValue.ALL_NEW)
                .build());
        return lockoutFrom(response.attributes());
    }

    /** Locks the source until the given time, bumps its level and restarts the failure count. */
    public void lock(String source, int newLevel, long lockedUntilEpoch, long nowEpoch) {
        db.updateItem(UpdateItemRequest.builder()
                .tableName(tables.table())
                .key(key(LOCKOUT_PK, source))
                .updateExpression("SET lockedUntil = :until, #lvl = :level, failures = :zero, expiresAt = :exp")
                .expressionAttributeNames(Map.of("#lvl", "level"))
                .expressionAttributeValues(Map.of(
                        ":until", n(lockedUntilEpoch),
                        ":level", n(newLevel),
                        ":zero", n(0),
                        ":exp", n(Math.max(lockedUntilEpoch, nowEpoch) + LockoutPolicy.RECORD_TTL_SECONDS)))
                .build());
    }

    public void clearLockout(String source) {
        db.deleteItem(DeleteItemRequest.builder().tableName(tables.table()).key(key(LOCKOUT_PK, source)).build());
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    private Map<String, AttributeValue> getItem(String pk, String sk) {
        var item = db.getItem(GetItemRequest.builder()
                .tableName(tables.table()).key(key(pk, sk)).consistentRead(true).build()).item();
        return item == null || item.isEmpty() ? null : item;
    }

    private TransactWriteItem putIfAbsent(Map<String, AttributeValue> item) {
        return TransactWriteItem.builder().put(Put.builder()
                .tableName(tables.table()).item(item)
                .conditionExpression("attribute_not_exists(pk)").build()).build();
    }

    /** Which write of the transaction failed its condition decides the error. */
    private static RuntimeException translate(TransactionCanceledException e, int pinWriteIndex) {
        var reasons = e.cancellationReasons();
        if (reasons != null && reasons.size() > pinWriteIndex
                && "ConditionalCheckFailed".equals(reasons.get(pinWriteIndex).code())) {
            return new PinInUseException();
        }
        return e;
    }

    private static Map<String, AttributeValue> key(String pk, String sk) {
        Map<String, AttributeValue> key = new HashMap<>();
        key.put("pk", s(pk));
        key.put("sk", s(sk));
        return key;
    }

    private static Map<String, AttributeValue> pinItem(String pinKey, String staffId) {
        Map<String, AttributeValue> item = key(PIN_PK, pinKey);
        item.put("staffId", s(staffId));
        return item;
    }

    private static Map<String, AttributeValue> toItem(SRTStaff staff) {
        Map<String, AttributeValue> item = key(SRTStaff.PK, staff.getId());
        item.put("id", s(staff.getId()));
        item.put("name", s(staff.getName()));
        item.put("role", s(staff.getRole()));
        item.put("active", AttributeValue.builder().bool(staff.isActive()).build());
        item.put("pinKey", s(staff.getPinKey()));
        item.put("createdAt", s(staff.getCreatedAt()));
        item.put("entityVersion", n(staff.getEntityVersion() == null ? 1 : staff.getEntityVersion()));
        if (staff.getStationId() != null) {
            item.put("stationId", s(staff.getStationId()));
        }
        return item;
    }

    private static SRTStaff fromItem(Map<String, AttributeValue> item) {
        SRTStaff staff = new SRTStaff();
        staff.setId(str(item, "id"));
        staff.setName(str(item, "name"));
        staff.setRole(str(item, "role"));
        staff.setStationId(str(item, "stationId"));
        staff.setActive(item.containsKey("active") && Boolean.TRUE.equals(item.get("active").bool()));
        staff.setPinKey(str(item, "pinKey"));
        staff.setCreatedAt(str(item, "createdAt"));
        staff.setEntityVersion(item.containsKey("entityVersion") ? Integer.valueOf(item.get("entityVersion").n()) : 1);
        return staff;
    }

    private static LockoutPolicy.State lockoutFrom(Map<String, AttributeValue> item) {
        return new LockoutPolicy.State(
                item.containsKey("failures") ? Integer.parseInt(item.get("failures").n()) : 0,
                item.containsKey("level") ? Integer.parseInt(item.get("level").n()) : 0,
                item.containsKey("lockedUntil") ? Long.parseLong(item.get("lockedUntil").n()) : 0L);
    }

    private static String str(Map<String, AttributeValue> item, String name) {
        AttributeValue v = item.get(name);
        return v == null ? null : v.s();
    }

    private static int idNumber(String id) {
        try {
            return Integer.parseInt(id.substring(id.lastIndexOf('-') + 1));
        } catch (RuntimeException e) {
            return Integer.MAX_VALUE;
        }
    }

    private static AttributeValue s(String value) {
        return AttributeValue.builder().s(value).build();
    }

    private static AttributeValue n(long value) {
        return AttributeValue.builder().n(Long.toString(value)).build();
    }
}
