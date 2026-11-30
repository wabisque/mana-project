// A user as the API answers with them — working in Acme, as its owner unless said — for the suites of the pages that need someone signed in.
export const acme = { id: 1, name: "Acme", role: "owner" };
export const apiUser = (more = {}) => ({ id: 1, name: "Ama Owusu", email: "ama@example.test", verified: true, pending_email: null, current_organisation_id: 1, organisations: [acme], ...more });
