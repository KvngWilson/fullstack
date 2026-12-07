import VendorOperationsPage from "./VendorOperationsPage";
export default function Orders() { return <VendorOperationsPage title="Orders" endpoint="orders" fields={["order_number", "status", "payment_status", "item_id", "quantity", "subtotal_cents", "currency"]} />; }
