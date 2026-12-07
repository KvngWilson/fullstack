import VendorOperationsPage from "./VendorOperationsPage";
export default function Products() { return <VendorOperationsPage title="Products" endpoint="products" fields={["id", "name", "base_price", "is_active"]} />; }
