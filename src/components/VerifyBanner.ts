/*
 * The banner asking a signed-in user to confirm their email (A2), shown by
 * AppLayout under the top bar while the session store says so. Resend link
 * sends the email again (once per banner: it then says it's sent); × hides
 * the banner until the next sign-in.
 */
import { defineComponent, ref } from "@ighx/mana";

import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";

export default defineComponent({
  setup() {
    const sessionStore = useSession();
    const toastStore = useToasts();
    
    const sending = ref(false);
    const sent = ref(false);

    async function resend() {
      sending.value = true;

      try {
        await sessionStore.resendVerification();
        sent.value = true;
      } catch {
        toastStore.error("Couldn't resend the link", "Something went wrong. Try again.");
      } finally {
        sending.value = false;
      }
    }

    return {
      sessionStore,
      sending,
      sent,
      resend,
    };
  },
  template: /* HTML */ `
<div class="banner" role="status" m-if="sessionStore.showVerifyBanner">
  <p>Confirm your email. We sent a link to <strong>{{ sessionStore.user?.email }}</strong>.</p>

  <div class="banner-actions">
    <span class="muted" m-if="sent">Sent. Check your inbox.</span>
    <button type="button" class="btn small" :disabled="sending || sent" @click="resend">Resend link</button>
    <button type="button" class="close" aria-label="Hide until next sign-in" @click="sessionStore.hideBanner()">×</button>
  </div>
</div>
`,
});
