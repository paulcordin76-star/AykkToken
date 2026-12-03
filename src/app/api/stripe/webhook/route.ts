import { NextRequest, NextResponse } from "next/server";
import { markDepositPaid, verifyStripeSignature } from "@/lib/wallet";

/** Stripe webhook: credits deposits when Checkout completes. Configure it for checkout.session.completed. */
export async function POST(req: NextRequest) {
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"))) {
    return new NextResponse("Invalid signature", { status: 400 });
  }
  const event = JSON.parse(payload) as {
    type: string;
    data: { object: { client_reference_id?: string; payment_status?: string; amount_total?: number } };
  };
  if (
    (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") &&
    event.data.object.payment_status === "paid" &&
    event.data.object.client_reference_id
  ) {
    markDepositPaid(event.data.object.client_reference_id, event.data.object.amount_total ?? 0);
  }
  return NextResponse.json({ received: true });
}
