/*
 * The confirm-email page, at /verify-email?token=… (A2), where the link in the
 * confirmation email leads. It confirms as soon as it opens and says how it
 * went (again if the link changes while it's open). Open to anyone, signed
 * in or not: signed in, confirming removes the
 * banner; an expired link points back to Ledger, where the banner can send
 * a new one.
 *
 * Components used: AppLogo.
 */
import {
  defineComponent,
  onWatcherCleanup,
  ref,
  useRoute,
  watch,
} from "@ighx/mana";

import AppLogo from "@/components/AppLogo.mana";
import { useSession } from "@/stores/session";

export default defineComponent({
  components: {
    AppLogo,
  },
  setup() {
    const route = useRoute();
    const sessionStore = useSession();
    const status = ref<"confirming" | "confirmed" | "expired" | "missing">("missing");

    // One confirmation per token: an answer that arrives after the token has
    // changed, or after the page has gone, is ignored.
    watch(() => route.query.token ?? "", token => {
      let current = true;

      onWatcherCleanup(() => current = false);
      status.value = token ? "confirming" : "missing";

      if(!token)
        return;

      const settle = (outcome: "confirmed" | "expired") => {
        if(current)
          status.value = outcome;
      };

      sessionStore.verify(token)
        .then(() => settle("confirmed"))
        .catch(() => settle("expired"));
    }, { immediate: true });

    return {
      status,
    };
  },
  template: /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Confirm your email</h1>

  <p class="lead" role="status" m-if="status == 'confirming'">
    <span class="spin dark" aria-hidden="true"></span>Confirming your email…
  </p>

  <Template m-else-if="status == 'confirmed'">
    <div class="notice" role="status">Your email is confirmed.</div>

    <p class="switch">
      <RouterLink to="/">Continue to Ledger</RouterLink>
    </p>
  </Template>

  <div class="alert" role="alert" m-else-if="status == 'expired'">
    This confirmation link has expired.
    <RouterLink to="/">Back to Ledger</RouterLink> to send a new one.
  </div>

  <div class="alert" role="alert" m-else>This page needs the link from your confirmation email.</div>
</div>
`,
});
