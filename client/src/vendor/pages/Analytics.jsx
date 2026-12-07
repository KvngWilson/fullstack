import VendorOperationsPage from "./VendorOperationsPage";
export default function Analytics() { return <VendorOperationsPage title="Analytics" endpoint="summary" fields={["active_products", "units", "low_stock", "out_of_stock"]} />; }
