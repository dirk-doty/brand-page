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
          Deleting the app doesn&rsquo;t delete your account. Email{' '}
          <a href="mailto:howdy@doty.media?subject=Delete%20my%20DOTY%20account">howdy@doty.media</a> from the
          address you sign in with and ask us to delete it. We&rsquo;ll do it within a week and email you when
          it&rsquo;s done.
        </p>
      </LegalSection>

      <LegalSection title="What We Delete From Our&nbsp;Server">
        <p>
          We delete your first name, your challenges and the challenge days you marked done. We also delete your IP
          address, your phone type and any locked backup. We delete the dates and times we saved, like when you
          signed in. We take you out of your crews. We delete your email address too, unless you bought from us or
          got a&nbsp;gift.
        </p>
        <p>
          If you do it in the app, it happens right away. Spare copies and logs on our server are gone within
          a&nbsp;week.
        </p>
      </LegalSection>

      <LegalSection title="What Stays After You&nbsp;Delete">
        <p>
          If you pay for DOTY Summit every four weeks, deleting your account doesn&rsquo;t stop the payments. Cancel
          any time at <a href="/manage">doty.media/manage</a>, and we won&rsquo;t charge you again.
        </p>
        <p>
          What&rsquo;s on your phone stays there until you delete the app. Any backup you or your phone saved
          somewhere else stays too.
        </p>
        <p>
          If you started a crew and other dads are in it, the crew stays. It keeps the name you gave it.
        </p>
        <p>
          If you bought from us or got a gift, we keep your email address and a record of what you got. We keep both
          for as long as we run the app. That way the app can open what you got if you come back. We also need our
          sales records for our taxes.
        </p>
        <p>
          Our inbox keeps the emails between you and us until you ask us to delete them. That includes the ones with
          your sign in codes.
        </p>
        <p>
          If you&rsquo;re on our email list, you stay on it until you unsubscribe. Tap unsubscribe in any email we
          send to the list. Our <a href="/privacy">Privacy Policy</a> says what else we keep and how to delete it.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
