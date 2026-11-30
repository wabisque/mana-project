// A user as the API answers with them, and the app mounted as main.ts mounts it — the real root component, router and stores — for the suites of the pages that need someone signed in.
export const apiUser = (more = {}) => ({ id: 1, name: "Ama Owusu", email: "ama@example.test", verified: true, pending_email: null, ...more });
