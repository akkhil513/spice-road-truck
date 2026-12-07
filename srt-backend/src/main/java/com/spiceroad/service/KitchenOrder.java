package com.spiceroad.service;

import com.spiceroad.model.SRTOrder;

import java.util.List;

/**
 * What the kitchen screen may see. Contact details, card reference, prices and payment data are
 * left out on purpose.
 */
public record KitchenOrder(String sk, String orderNumber, String source, String orderType,
                           String tableNumber, String customerName, String status, String orderTime,
                           String sentToKitchenAt, List<Item> items) {

    public record Item(String lineId, String name, int quantity, String itemStatus, String stationId) {
    }

    /** Every line of the order, for screens that are not tied to a station. */
    public static KitchenOrder from(SRTOrder order) {
        return build(order, null);
    }

    /** Only the lines this station may see; a show-all station sees every line. */
    public static KitchenOrder forStation(SRTOrder order, StationRouter.Station station) {
        return build(order, station);
    }

    private static KitchenOrder build(SRTOrder order, StationRouter.Station station) {
        List<Item> items = order.getItems() == null ? List.of() : order.getItems().stream()
                .filter(i -> station == null || StationRouter.canSee(station, i.getStationId()))
                .map(i -> new Item(i.getLineId(), i.getName(), i.getQuantity(),
                        ItemStatus.ofStored(i.getItemStatus()).name(), i.getStationId()))
                .toList();
        return new KitchenOrder(order.getSk(), order.getOrderNumber(), order.getSource(),
                order.getOrderType(), order.getTableNumber(), order.getCustomerName(),
                order.getStatus(), order.getOrderTime(), order.getSentToKitchenAt(), items);
    }
}
