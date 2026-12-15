// The registered company behind Clinik, shown wherever a customer or an auditor must be able to identify who is being paid.

/**
 * Legal entity name as registered.
 *
 * Three names are in play, and they are not interchangeable:
 *   - Legal name  "WisRight Technologies Private Limited"   (certificate of incorporation)
 *   - DBA         "WisRight Technologies P Limited Nexus"   (HDFC's merchant record)
 *   - Product     "Clinik"                                  (this application)
 *
 * The legal name is what the card schemes want displayed, and HDFC's compliance
 * desk asked for it specifically -- without the "Nexus" suffix that their own
 * merchant record carries. Their reviewer rejected two earlier attempts: first
 * for showing the name at all only in small grey text, then for leaving the
 * product name "Clinik" as the bold mark at the top of the page. A cardholder
 * must be able to read who they are paying before they pay, and the name they
 * read has to line up with what reaches their card statement.
 *
 * Rendered through `<MerchantName>`, which decides weight and contrast in one
 * place. Do not inline this constant with ad-hoc styling -- that is how the
 * first rejection happened.
 *
 * This file is the single source for the name in the client. It is NOT the only
 * copy in the product: the policy and help documents in the
 * `admin_configurations` table hold the name inside stored HTML, which no
 * TypeScript constant can reach, and those rows still say "WisRight
 * Technologies Pvt Ltd" -- so a policy page currently prints this spelling in its
 * heading and the short one in its body. Fixing that is a database edit, not a code
 * change. Renaming the entity therefore means changing this
 * value AND running a migration over those rows (see
 * `scripts/entity-rename-wisright.sql` for the previous rename, which spanned
 * 37 occurrences).
 */
export const LEGAL_ENTITY_NAME = "WisRight Technologies Private Limited";
