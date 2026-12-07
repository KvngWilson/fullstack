import VendorOperationsPage from "./VendorOperationsPage";
export default function Inventory() { return <VendorOperationsPage title="Inventory" endpoint="inventory" fields={["id", "name", "sku", "stock", "version"]} />; }
