import AccountHeader from "@/components/layout/AccountHeader";
export default function SavedCards() {
  return <div className="landing-container section-wrap"><AccountHeader title="Payment methods" description="Payment credentials are handled by the payment provider." /><p>Saving cards is unavailable until provider-tokenized enrollment is integrated. Do not enter card details into this application.</p></div>;
}
