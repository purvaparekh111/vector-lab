export const corpus = [
  ['refund', 'Refund policy', 'Support', 'staff', 'Customers may request a refund within 30 days of purchase. Refunds are returned to the original payment method. Contact customer support for an exception.'],
  ['shipping', 'Shipping guide', 'Support', 'staff', 'Standard shipping takes five business days. Priority delivery arrives within two business days. The warehouse issues a tracking number when a parcel leaves.'],
  ['retention', 'Backup retention', 'Security', 'admin', 'Database snapshots are retained for 45 days. The security team tests disaster recovery quarterly. Only infrastructure administrators can restore a snapshot.'],
  ['access', 'Access management', 'Security', 'staff', 'Employees request workspace access through the service desk. The workspace owner approves permissions. Revoke access immediately when an employee leaves.'],
  ['indexing', 'Indexing runbook', 'Engineering', 'staff', 'Incremental indexing replaces changed document chunks and skips unchanged content. Each active chunk records its document version and source offsets. Retries use the same stable document ID.'],
  ['retrieval', 'Search architecture', 'Engineering', 'staff', 'Hybrid search combines keyword ranking with vector similarity. Reciprocal rank fusion merges the candidate lists. A second-stage reranker can improve results for ambiguous questions.'],
  ['incident', 'Incident response', 'Security', 'staff', 'Declare a severity-one incident through the on-call pager. The incident commander records a timeline and assigns owners. Complete a blameless review within five business days.'],
  ['hotel', 'Travel expenses', 'Finance', 'staff', 'The hotel reimbursement cap is 150 dollars per night. Attach itemized receipts to the expense report. Approval is required before booking international travel.'],
  ['payroll', 'Payroll reconciliation', 'Finance', 'admin', 'Payroll reconciliation runs on the 25th of each month. Finance administrators review exceptions before payroll release. Quarterly payroll audit records are limited to administrators.'],
  ['invoice', 'Invoice payments', 'Finance', 'staff', 'Vendor invoices are paid within 30 days of approval. The purchasing team verifies the invoice against its purchase order. Route payment discrepancies to accounts payable.'],
  ['ai', 'Answer verification', 'Engineering', 'staff', 'Grounded answers cite the passage that supports each factual claim. If evidence is insufficient, abstain. Use labeled retrieval cases to detect quality regressions before release.'],
  ['privacy', 'Data deletion', 'Security', 'staff', 'A privacy request to erase account data must be resolved within 30 days. Confirm the requester’s identity before removing records. Archive a record of the request in the privacy register.']
].map(([id, title, department, role, text]) => ({id, title, department, role, text, version: 1}));

export const judgments = [
  ['How long can I ask for my money back?', ['refund']],
  ['What is the delivery time for priority shipping?', ['shipping']],
  ['What is the disaster recovery snapshot retention?', ['retention']],
  ['Who approves workspace permissions?', ['access']],
  ['How do indexing retries identify updated documents?', ['indexing']],
  ['How do keyword and vector results get merged?', ['retrieval']],
  ['Who coordinates a severity-one incident?', ['incident']],
  ['What is the lodging reimbursement cap?', ['hotel']],
  ['What day is payroll reconciliation?', ['payroll']],
  ['When are vendor bills paid?', ['invoice']],
  ['What should a grounded answer do without evidence?', ['ai']],
  ['How long do we have to erase an account?', ['privacy']]
];
