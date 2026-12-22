import { useEffect } from 'react';
import LegalLayout, { LegalSection } from '../components/legal/LegalLayout';

// Google Play asks for this page: it names the app, shows the steps first and says what we keep.
// The steps match the app's Settings screen, word for word on the two buttons.
export default function DeleteAccount() {
  useEffect(() => {
    document.title = 'Delete Your DOTY Account | Dad of the Year';
  }, []);

  return (
    <LegalLayout title="Delete Your DOTY&nbsp;Account">
      <LegalSection title="Delete It in the&nbsp;App">
        <ol>
          <li>Open the app, DOTY: Dad of the Year.</li>
          <li>Tap the gear to open Settings. Sign in if you&rsquo;re signed out.</li>
          <li>Tap &ldquo;Delete my account.&rdquo;</li>
          <li>Tap &ldquo;Yes, delete it.&rdquo;</li>
        </ol>
      </LegalSection>

      <LegalSection title="If You Don&rsquo;t Have the&nbsp;App">
        <p>
          Email{' '}
          <a href="mailto:howdy@doty.media?subject=Delete%20my%20DOTY%20account">howdy@doty.media</a> from the
          address you sign in with and ask us to delete your account. We&rsquo;ll do it within a week and email you
          when it&rsquo;s done.
        </p>
      </LegalSection>

      <LegalSection title="What We Delete From Our&nbsp;Server">
        <p>
          We delete your first name, your challenges, the days you marked done and any locked backup you kept with
          us. We take you out of your crews. We delete your email address too, unless you bought from us or got a
          gift.
        </p>
        <p>
          If you do it in the app, it happens right away. Spare copies on our server are gone within a&nbsp;week.
        </p>
      </LegalSection>

      <LegalSection title="What Stays After You&nbsp;Delete">
        <p>
          What&rsquo;s on your phone stays there until you delete the app. Any backup you or your phone saved stays
          where it is.
        </p>
        <p>
          If you bought from us or got a gift, we keep your email address and what you got. We need that for our
          taxes, and so the app opens it if you come back.
        </p>
        <p>
          If you&rsquo;re on our email list, you stay on it until you tap unsubscribe in any of our emails. Our{' '}
          <a href="/privacy">Privacy Policy</a> says what else we keep and how to delete it.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
