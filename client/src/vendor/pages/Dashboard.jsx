import VendorOperationsPage from "./VendorOperationsPage";
export default function Dashboard() { return <VendorOperationsPage title="Dashboard" endpoint="summary" fields={["active_products", "units", "low_stock", "out_of_stock"]} />; }
