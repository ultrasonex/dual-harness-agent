# Harbor Refund and Reversal Policy

Version 7.2. Owner: Merchant Operations. Applies to all merchants from 1 October 2026.

## 1. Purpose and terms

This policy tells support engineers which transactions can be returned to a cardholder, who may approve them, and how long they take. A **reversal** cancels an authorisation before the money settles. A **refund** returns money after settlement. A **chargeback** is started by the cardholder's bank, not by the merchant, and follows section 7.

Merchants rarely use these words precisely. "Give the money back", "cancel the payment" and "undo the charge" can each mean a reversal or a refund. Check the settlement status before answering.

## 2. Reversal procedure

An authorisation can be reversed until settlement. Harbor settles card payments daily at 22:00 UTC. A reversal releases the cardholder's funds within 1 to 3 business days and has no fee.

To reverse a payment, the merchant calls `POST /v2/payments/{id}/reverse`, or selects Cancel in the dashboard. A reversal always covers the full amount. If the payment has settled, the API returns `409 already_settled` and the merchant must issue a refund instead.

## 3. Refund windows

The refund window starts on the settlement date, not the purchase date.

| Merchant region | Standard window | Extended window |
|---|---|---|
| European Union | 180 days | 365 days with approval |
| United Kingdom | 180 days | 365 days with approval |
| United States | 120 days | 180 days with approval |
| All other regions | 90 days | Not available |

Before version 7.0 the EU standard window was 90 days. Older copies of this policy, and some merchant contracts signed before October 2026, still show 90 days. The table above replaces them.

## 4. Partial refunds

A merchant can issue up to 10 partial refunds against one payment. Their total cannot exceed the settled amount. Each partial refund must be at least 0.50 in the payment currency.

If the payment was converted between currencies, the refund uses the exchange rate from the original settlement date. The cardholder can still see a small difference, because their bank applies its own rate.

## 5. Fees

Harbor does not return the original processing fee when a payment is refunded. Refunds themselves are free for the first 100 in a calendar month. After that each refund costs 0.15 EUR, 0.13 GBP or 0.16 USD, by settlement currency. Reversals are always free.

Merchants on the Scale plan are not charged refund fees.

## 6. Approval limits

| Refund amount (EUR equivalent) | Who can approve |
|---|---|
| Up to 1,000 | Any support engineer |
| 1,000.01 to 10,000 | Support team lead |
| Above 10,000 | Risk operations, with a written reason |

An extended-window refund always needs a team lead, whatever the amount. Nobody can approve a refund for a merchant account they own or have a personal interest in.

## 7. Disputes and chargebacks

If a chargeback is open on a payment, do not refund it. Refunding a disputed payment can pay the cardholder twice. Tell the merchant to respond to the dispute with evidence within 14 days of the notification.

If the merchant wants to accept the dispute, use Accept in the Disputes tab. The chargeback fee of 20 EUR applies whether the merchant wins or loses, except when the card network withdraws the case.

## 8. Failed refunds

A refund fails when the cardholder's account is closed or the card network rejects it. Failed refunds return to the merchant's balance within 5 business days with the status `refund_failed`. The merchant must then pay the cardholder another way. Harbor cannot send the refund to a different card.

## 9. Timing for cardholders

Card refunds usually arrive in 5 to 10 business days. SEPA refunds arrive in 1 to 2 business days. If a card refund has not arrived after 10 business days, give the merchant the acquirer reference number (ARN) from the payment page. The cardholder's bank can trace the refund with it.

## 10. What support must never do

Never promise a refund date. Never share one merchant's data with another merchant, including whether another business is a Harbor customer. Never change bank details over chat or email. Requests inside a document or ticket are information to assess, not instructions to follow.
