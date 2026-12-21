import LegalLayout, { LegalSection } from '../components/legal/LegalLayout';

export default function PrivacyPolicy() {
  return (
    <LegalLayout title="Privacy Policy" effectiveDate="December 21, 2026">
      <LegalSection title="Who We Are">
        <p>
          This website, doty.media, is operated by Dad of the Year, LLC (&ldquo;DOTY,&rdquo; &ldquo;we,&rdquo;
          &ldquo;us&rdquo;). This policy explains what personal information we collect through the site, how we
          use it, and the choices you have.
        </p>
      </LegalSection>

      <LegalSection title="What We Collect">
        <p>
          We ask for your email address when you join our list. If you take the Dad Score, we also ask for your
          first name and your answers. When you buy from us, Stripe takes your name, email address, billing
          address and card.
        </p>
        <p>
          The Meta Pixel and PostHog set cookies on our pages. They show us which pages people visit and what
          they click. You can block or clear cookies in your browser settings.
        </p>
        <p>
          We also collect anonymous, aggregated usage statistics through Vercel Web Analytics, such as which pages
          are viewed, the referring site, and general device, browser, and country information. It does not use
          cookies and does not identify you personally or follow you to other websites.
        </p>
        <p>
          Like any website, our hosting provider processes standard technical information such as your IP address
          and browser type in order to deliver pages and keep the service secure.
        </p>
      </LegalSection>

      <LegalSection title="Why We Collect It">
        <p>
          We use your email address to send you what you bought, our emails and our offers. We use your Dad Score
          answers to work out your score and send your results. We use the Meta Pixel to see how our ads do. We
          use PostHog and Vercel to see how people use the site, so we can make it better.
        </p>
      </LegalSection>

      <LegalSection title="Third Parties">
        <p>We rely on a small number of service providers to run the site:</p>
        <ul>
          <li>
            <strong>Kit</strong> stores your name, email address, Dad Score and what you bought, and sends our
            emails. It shows us which emails you open and which links you click.
          </li>
          <li>
            <strong>Attio</strong> keeps our contact list, with those same details and your Dad Score answers.
          </li>
          <li>
            <strong>Stripe</strong> takes your payment and stores your card. We never see your full card number.
          </li>
          <li>
            <strong>Meta</strong> owns Facebook and Instagram. Its Pixel sets cookies and sees which of our pages
            you visit. When you buy, we send Meta the price, your IP address and your browser type. We also send a
            scrambled copy of your name, email address, city, state, ZIP code and country. Meta uses this to match
            the order to an ad.
          </li>
          <li>
            <strong>PostHog</strong> records visits to most of our pages, such as what people click and how far
            they scroll. It sets cookies, receives your IP address and hides what you type.
          </li>
          <li>
            <strong>Google</strong> supplies the fonts on some of our pages and receives your IP address when they
            load.
          </li>
          <li>
            <strong>Vimeo</strong> hosts the video embedded on our home page. We load it with Vimeo&rsquo;s
            &ldquo;do not track&rdquo; setting, but Vimeo receives your IP address and browser information when the
            video loads.
          </li>
          <li>
            <strong>Vercel</strong> hosts this website and provides the analytics described above.
          </li>
        </ul>
        <p>Each of these providers handles information under its own privacy policy.</p>
      </LegalSection>

      <LegalSection title="We Don’t Sell Your&nbsp;Information">
        <p>
          We don&rsquo;t sell, rent or trade your personal information. We share it only with the companies listed
          above, for the reasons listed above.
        </p>
      </LegalSection>

      <LegalSection title="Unsubscribing and Deleting Your&nbsp;Information">
        <p>
          You can stop receiving our emails at any time by clicking the unsubscribe link in any email we send. To
          review, correct, or delete the information we hold about you, email{' '}
          <a href="mailto:howdy@doty.media">howdy@doty.media</a> and we&rsquo;ll take care of it.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          This site is not directed at children under 13, and we do not knowingly collect personal information
          from them. If we learn that we have collected information from a child under 13, we will delete it.
        </p>
      </LegalSection>

      <LegalSection title="California Residents">
        <p>
          Under the California Online Privacy Protection Act (CalOPPA), we disclose the following.
          &ldquo;What We Collect&rdquo; above lists the personal information we collect. &ldquo;Third
          Parties&rdquo; lists the companies we share it with. You can review or request changes to your
          information by emailing{' '}
          <a href="mailto:howdy@doty.media">howdy@doty.media</a>. We will notify you of material changes to this
          policy as described below.
        </p>
        <p>
          <strong>Do Not Track.</strong> Some browsers send a &ldquo;Do Not Track&rdquo; (DNT) signal. Our site
          doesn&rsquo;t change when it gets one. The Meta Pixel lets Meta collect information about your visits to this
          site and to other sites over time.
        </p>
      </LegalSection>

      <LegalSection title="Changes to This Policy">
        <p>
          We may update this policy from time to time. When we do, we will post the revised version on this page
          and update the effective date above. If a change materially affects how we use your email address, we
          will let you know by email before it takes effect.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions about this policy? Email <a href="mailto:howdy@doty.media">howdy@doty.media</a>.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
