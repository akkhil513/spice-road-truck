package com.spiceroad.repository;

import com.spiceroad.config.SrtTables;
import com.spiceroad.model.SRTStation;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import software.amazon.awssdk.enhanced.dynamodb.DynamoDbTable;
import software.amazon.awssdk.enhanced.dynamodb.Expression;
import software.amazon.awssdk.enhanced.dynamodb.Key;
import software.amazon.awssdk.enhanced.dynamodb.model.PutItemEnhancedRequest;
import software.amazon.awssdk.enhanced.dynamodb.model.QueryConditional;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ReturnValue;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

/** Station records. Only keyed reads: a Query on the STATION partition, never a Scan. */
@ApplicationScoped
public class SRTStationRepository {

    public static final String PK = "STATION";

    @Inject
    DynamoDbTable<SRTStation> stationTable;

    @Inject
    DynamoDbClient dynamoDbClient;

    @Inject
    SrtTables tables;

    /** Every station, in screen order. A restaurant has at most a handful, so one page is enough. */
    public List<SRTStation> list() {
        return stationTable.query(QueryConditional.keyEqualTo(Key.builder().partitionValue(PK).build()))
                .items().stream()
                .sorted(Comparator.comparing((SRTStation s) -> s.getSortOrder() == null ? Integer.MAX_VALUE : s.getSortOrder())
                        .thenComparing(SRTStation::getId))
                .toList();
    }

    public SRTStation get(String id) {
        return stationTable.getItem(Key.builder().partitionValue(PK).sortValue(id).build());
    }

    /** Saves a new station; fails with ConditionalCheckFailedException if the id already exists. */
    public void create(SRTStation station) {
        station.setPk(PK);
        station.setSk(station.getId());
        stationTable.putItem(PutItemEnhancedRequest.builder(SRTStation.class)
                .item(station)
                .conditionExpression(Expression.builder().expression("attribute_not_exists(pk)").build())
                .build());
    }

    /** Replaces an existing station; fails with ConditionalCheckFailedException if it is gone. */
    public void replace(SRTStation station) {
        station.setPk(PK);
        station.setSk(station.getId());
        stationTable.putItem(PutItemEnhancedRequest.builder(SRTStation.class)
                .item(station)
                .conditionExpression(Expression.builder().expression("attribute_exists(pk)").build())
                .build());
    }

    public void delete(String id) {
        stationTable.deleteItem(Key.builder().partitionValue(PK).sortValue(id).build());
    }

    /** Next id from the shared counter item, same approach as dishes: station-1, station-2, ... */
    public String nextId() {
        var response = dynamoDbClient.updateItem(UpdateItemRequest.builder()
                .tableName(tables.table())
                .key(Map.of(
                        "pk", AttributeValue.builder().s("COUNTER").build(),
                        "sk", AttributeValue.builder().s("station-counter").build()))
                .updateExpression("ADD #count :increment")
                .expressionAttributeNames(Map.of("#count", "count"))
                .expressionAttributeValues(Map.of(":increment", AttributeValue.builder().n("1").build()))
                .returnValues(ReturnValue.UPDATED_NEW)
                .build());
        return "station-" + response.attributes().get("count").n();
    }
}
