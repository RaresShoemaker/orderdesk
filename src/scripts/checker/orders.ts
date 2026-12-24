import { readData } from "../generate/files.ts";
import type { ShopOrder, ErpOrder, Payment, OrderProblemType } from "../generate/orders.ts";

//i want to create a function that gets the shopOrders and the erpOrders 
// and return an array of all the orders that are paid but missing in the ERP

// to do that you do a dictionary (set or hashMap) from orders, pay,ent and store the orderID
//then validate for each order in the erp take the id and do a validation, if is not ther push the or

const shopOrders = readData<ShopOrder[]>("shop-orders.json")
const erpOrders = readData<ErpOrder[]>("erp-orders.json")
const payments = readData<Payment[]>("payments.json")

// ---- Rules: each one returns the ids of the orders that have the problem ----

const checkErpOrders = (orders: ShopOrder[], erpOrders: ErpOrder[]): string[] => {
    const missingErp: string[] = [];

    const erpOrderIds = new Set<string>();
    for (const erpOrder of erpOrders) {
        erpOrderIds.add(erpOrder.orderId)
    }

    for (const order of orders) {
        if (order.status === "paid" && !erpOrderIds.has(order.orderId)) {
            missingErp.push(order.orderId)
        }
    }

    return missingErp;
}

const checkChargedTwice = (payments: Payment[]): string[] => {
    const capturedCount = new Map<string, number>();
    for (const payment of payments) {
        if (payment.status === "captured") {
            const count = capturedCount.get(payment.orderId) ?? 0;
            capturedCount.set(payment.orderId, count + 1)
        }
    }

    const chargedTwice: string[] = [];
    for (const [orderId, count] of capturedCount) {
        if (count > 1) {
            chargedTwice.push(orderId)
        }
    }

    return chargedTwice;
}

const checkWrongSku = (orders: ShopOrder[], erpOrders: ErpOrder[]): string[] => {
    const shopOrdersById = new Map<string, ShopOrder>();
    for (const order of orders) {
        shopOrdersById.set(order.orderId, order)
    }

    const wrongSku: string[] = [];
    for (const erpOrder of erpOrders) {
        const shopOrder = shopOrdersById.get(erpOrder.orderId);
        if (!shopOrder) continue;

        // Every SKU in the ERP must be one that the customer ordered
        const orderedSkus = new Set(shopOrder.lines.map((line) => line.sku));
        if (erpOrder.lines.some((line) => !orderedSkus.has(line.sku))) {
            wrongSku.push(erpOrder.orderId)
        }
    }

    return wrongSku;
}

const checkAmountMismatch = (orders: ShopOrder[], payments: Payment[]): string[] => {
    const totalByOrder = new Map<string, number>();
    for (const order of orders) {
        totalByOrder.set(order.orderId, order.totalCents)
    }

    // A Set, so an order with two wrong payments is listed only once
    const amountMismatch = new Set<string>();
    for (const payment of payments) {
        const total = totalByOrder.get(payment.orderId);
        if (total === undefined) continue;

        if (payment.status === "captured" && payment.amountCents !== total) {
            amountMismatch.add(payment.orderId)
        }
    }

    return [...amountMismatch];
}

const checkShippedWithoutPayment = (payments: Payment[], erpOrders: ErpOrder[]): string[] => {
    // A refunded payment also counts: the customer did pay at first
    const paidOrderIds = new Set<string>();
    for (const payment of payments) {
        if (payment.status !== "failed") {
            paidOrderIds.add(payment.orderId)
        }
    }

    const shippedWithoutPayment: string[] = [];
    for (const erpOrder of erpOrders) {
        if (erpOrder.status === "shipped" && !paidOrderIds.has(erpOrder.orderId)) {
            shippedWithoutPayment.push(erpOrder.orderId)
        }
    }

    return shippedWithoutPayment;
}

const checkRefundedButOpen = (orders: ShopOrder[], erpOrders: ErpOrder[]): string[] => {
    const refundedOrderIds = new Set<string>();
    for (const order of orders) {
        if (order.status === "refunded") {
            refundedOrderIds.add(order.orderId)
        }
    }

    const refundedButOpen: string[] = [];
    for (const erpOrder of erpOrders) {
        if (erpOrder.status === "open" && refundedOrderIds.has(erpOrder.orderId)) {
            refundedButOpen.push(erpOrder.orderId)
        }
    }

    return refundedButOpen;
}

// ---- Runs every rule and collects the results: order id -> list of problems ----

const findProblems = (
    orders: ShopOrder[],
    payments: Payment[],
    erpOrders: ErpOrder[],
): Map<string, OrderProblemType[]> => {
    const problemsByOrder = new Map<string, OrderProblemType[]>();

    const addProblem = (orderIds: string[], problem: OrderProblemType) => {
        for (const orderId of orderIds) {
            const problems = problemsByOrder.get(orderId) ?? [];
            problemsByOrder.set(orderId, [...problems, problem])
        }
    }

    // A new rule needs one new line here
    addProblem(checkErpOrders(orders, erpOrders), "paid_missing_in_erp");
    addProblem(checkChargedTwice(payments), "charged_twice");
    addProblem(checkWrongSku(orders, erpOrders), "wrong_sku");
    addProblem(checkAmountMismatch(orders, payments), "amount_mismatch");
    addProblem(checkShippedWithoutPayment(payments, erpOrders), "shipped_without_payment");
    addProblem(checkRefundedButOpen(orders, erpOrders), "refunded_but_open");

    return problemsByOrder;
}


if (import.meta.main) {
    const result = findProblems(shopOrders, payments, erpOrders);
    console.log("orders with problems:", result.size)
    console.log(result)
}
