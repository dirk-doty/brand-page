import LegalLayout, { LegalSection } from '../components/legal/LegalLayout';

export default function PrivacyPolicy() {
  return (
    <LegalLayout title="Privacy Policy" effectiveDate="December 22, 2026">
      <LegalSection title="Who We Are">
        <p>
          Dad of the Year, LLC (&ldquo;DOTY,&rdquo; &ldquo;we,&rdquo; &ldquo;us&rdquo;) runs this website,
          doty.media, and our phone app, DOTY: Dad of the Year. This policy covers both. It says what personal
          information we collect, how we use it and what choices you have.
        </p>
      </LegalSection>

      <LegalSection title="What We Collect">
        <p>
          We ask for your email address when you join our list on our home page. If you take the Dad Score, we
          ask for your first name, your email address and your answers. When you buy from us, Stripe takes your
          name, email address, billing address and card. If you start an order and don&rsquo;t finish it, Stripe
          may still give us your name and email address.
        </p>
        <p>
          The Meta Pixel and PostHog set cookies on our pages. They show us which pages people visit and what
          they click. Stripe sets cookies on the pages with our card form, to stop fraud. You can block or clear
          cookies in your browser settings. These tools and our web host also get your IP address, device and
          browser type.
        </p>
        <p>
          We keep a record of what you bought and any email you send us. We see which of our emails you open,
          which links you click and when you first open some of our products. Our site records visits to many of
          its pages, so we can play them back. We can often tell your city and ZIP code. One of our tools uses
          your email address to look up your job, photo and social media pages.
        </p>
      </LegalSection>

      <LegalSection id="app" title="The DOTY&nbsp;App">
        <p>
          The app saves the notes you write, your photos and your kids&rsquo; names and birthdays on your phone. We
          can&rsquo;t see any of it. Your phone&rsquo;s own backup may send a copy to Apple or Google.
        </p>
        <p>
          You can also make a backup in the app. The app locks it before it leaves your phone, and only you have the
          recovery code that opens it. You pick where to keep the file. You can keep a copy on our server too. We
          can&rsquo;t open it, even if you lose the code.
        </p>
        <p>
          You can use the app without an account. You only sign in to use crews and challenges, to open what you
          bought or to keep a backup with us. We email you a six digit code. Signing in doesn&rsquo;t put you on our
          email list or our contact list.
        </p>
        <p>
          Our server keeps your email address, your first name, your crews and your challenges. It also has the
          challenge days you marked done and what you bought from us or got as a gift. Your IP address and your phone
          type are there too, and so is any locked backup you keep with us. We save dates and times, like when you
          signed in, joined a crew or marked a day done.
        </p>
        <p>
          We use your information to sign you in, run your crews and challenges, and give you what you bought. The app
          encrypts what it sends to our server, and the server keeps it encrypted. That helps keep other people out.
        </p>
        <p>
          The dads in your crew see your first name. When your crew takes a challenge together, they also see which
          days you marked done. They can&rsquo;t see your notes, your photos or anything about your kids.
        </p>
        <p>The app has no ads. It doesn&rsquo;t use the Meta Pixel or PostHog.</p>
        <p>
          Our server keeps your information until you <a href="/delete-account">delete your account</a>. You can do
          that in the app, under Settings, or by email. If you bought from us or got a gift, we still keep your email
          address and a record of what you got. We keep both for as long as we run the app. That way the app can open
          what you got if you come back. We also need our sales records for our taxes.
        </p>
      </LegalSection>

      <LegalSection title="Why We Collect It">
        <p>
          We use your email address to send you what you bought, our emails and our offers. We use your Dad Score
          answers to work out your score and send your results. We use the Meta Pixel to see how our ads do and to
          help Meta pick who sees them. We use PostHog and Vercel to see how people use the site, so we can make
          it better. We keep a contact list so we know who our dads are.
        </p>
      </LegalSection>

      <LegalSection title="Our Email List">
        <p>
          You go on our email list when you join on our home page, start the Dad Score or buy from us. If you
          don&rsquo;t finish an order, we may add you and email you a link to finish it. Our emails give you ideas
          for time with your kids, and they sell what we make. Every email to the list has an unsubscribe link.
        </p>
      </LegalSection>

      <LegalSection title="Ads and Affiliate&nbsp;Links">
        <p>
          We run ads on Facebook and Instagram, and we share some of your information with Meta to do it.
          &ldquo;Third Parties&rdquo; below says what Meta gets, what it&rsquo;s for and how to limit it.
        </p>
        <p>
          Some links on our gear page are affiliate links. Links in our emails may be too. When you buy through
          one, the shop pays us a commission. It costs you nothing extra. The shop and its affiliate network can
          see that you came from us.
        </p>
      </LegalSection>

      <LegalSection title="Third Parties">
        <p>Here&rsquo;s who gets your information, what they get and why:</p>
        <ul>
          <li>
            <strong>Kit</strong> stores your name, email address, Dad Score, answers and what you bought. It sends
            our emails. It records which emails you open, which links you click, your city and when you first open
            some of our products.
          </li>
          <li>
            <strong>Attio</strong> keeps our contact list, with your name, email address, Dad Score, answers and
            what you bought. It uses your email address to look up more about you, such as your city, job, photo, a
            short bio and your social media pages. It may also hold emails between you and us.
          </li>
          <li>
            <strong>Stripe</strong> takes your payment and stores your card. We never see your full card number.
            Stripe also gets your IP address and browser type when our card form loads, even if you don&rsquo;t
            buy.
          </li>
          <li>
            <p>
              <strong>Meta</strong> owns Facebook and Instagram. Its Pixel sets cookies on our pages and gets your
              IP address and browser type. It sees which of our pages you visit, what you click and every Dad Score
              answer you tap. When you start an order, it sees the product and the price. It may also read the name
              and email address you type in our forms. It may scramble that email address and look for a matching
              account.
            </p>
            <p className="mt-2">
              When you buy, the Pixel and our website&rsquo;s server tell Meta what you bought and the price. They
              also send a scrambled copy of your name, email address, city, state, ZIP code and country. Meta uses
              these details to match orders to ads and to pick who sees our ads. You can limit that in your Facebook
              or Instagram settings.
            </p>
          </li>
          <li>
            <strong>PostHog</strong> makes the recordings of your visits. It sees what you click, how far you
            scroll, your Dad Score, your answers and the first name on your results page. It also sees when you
            start an order, what you buy, what you pay and if a charge fails. PostHog sets cookies and hides what
            you type. It uses your IP address to work out your city and ZIP code.
          </li>
          <li>
            <strong>Google</strong> hosts our howdy@doty.media inbox. It keeps the emails between you and us until
            you ask us to delete them. Google also supplies the fonts on some of our pages and gets your IP address
            when they load. When you sign in to our app, Google sends the email with your code, so it gets your email
            address.
          </li>
          <li>
            <strong>Supabase</strong> runs the server for our app, so it has everything our server keeps. It gets
            your IP address and phone type when the app connects. If you&rsquo;ve bought from us or got a gift, it has
            your email address and what you got. That&rsquo;s true even if you never open the app.
          </li>
          <li>
            <strong>Apple, Google and Expo</strong> deliver the app. The company you get it from can see that you
            downloaded it. Apple and Google may tell us what phone you have, how often you open the app and if it
            crashes. We use that to find and fix problems in the app.
          </li>
          <li>
            <strong>Vimeo</strong> hosts the video on our home page. We load it with Vimeo&rsquo;s &ldquo;do not
            track&rdquo; setting. Vimeo still gets your IP address and browser details when the video loads.
          </li>
          <li>
            <strong>Vercel</strong> hosts this website. It gets your IP address and browser type to deliver pages
            and keep the site secure. Its Web Analytics tool counts visits. We get anonymous totals, such as which
            pages people view and which site sent them. Those totals include device, browser, city and country.
            The tool doesn&rsquo;t use cookies, identify you or follow you to other websites.
          </li>
          <li>
            <strong>Formspree</strong> took sign ups on our home page until December 21, 2026. It may still have
            those email addresses.
          </li>
          <li>
            <strong>ScoreApp</strong> ran our Dad Score until December 16, 2026. It may still have the names, email
            addresses and answers.
          </li>
        </ul>
        <p>
          Each of these companies handles information under its own privacy policy. So does any site we link to,
          such as the shops on our gear page. When Supabase and Google handle your app account, they also have to
          protect it the way this policy says.
        </p>
        <p>
          We also use other office software and AI tools in our work. They may handle some of your details for us.
        </p>
      </LegalSection>

      <LegalSection title="We Don’t Sell Your&nbsp;Information">
        <p>
          We don&rsquo;t sell, rent or trade your personal information. We share it in the ways described above.
        </p>
      </LegalSection>

      <LegalSection title="Unsubscribing and Deleting Your&nbsp;Information">
        <p>
          You can stop our emails at any time. Click the unsubscribe link in any email to our list. To see,
          correct or delete the information we have about you, email{' '}
          <a href="mailto:howdy@doty.media">howdy@doty.media</a> and we&rsquo;ll take care of it. We keep our sales
          records, because we need them for our taxes.
        </p>
        <p>
          <a href="/delete-account">Here&rsquo;s how to delete your app account.</a>
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          This site and our app aren&rsquo;t for children under 13. We don&rsquo;t knowingly collect personal
          information from them. If we learn we have, we&rsquo;ll delete it. The app keeps your kids&rsquo; names,
          birthdays and photos on your phone. We can&rsquo;t see them.
        </p>
      </LegalSection>

      <LegalSection title="California Residents">
        <p>
          The California Online Privacy Protection Act (CalOPPA) requires us to tell you this. The sections above
          list the personal information we collect. &ldquo;Third Parties&rdquo; says who we share it with. To see
          your information or ask for changes, email{' '}
          <a href="mailto:howdy@doty.media">howdy@doty.media</a>.
        </p>
        <p>
          <strong>Do Not Track.</strong> Some browsers send a &ldquo;Do Not Track&rdquo; (DNT) signal. Our site
          doesn&rsquo;t change when it gets one. The Meta Pixel lets Meta collect information about your visits to this
          site and to other sites over time.
        </p>
      </LegalSection>

      <LegalSection title="Changes to This Policy">
        <p>
          We may update this policy. When we do, we&rsquo;ll post the new version on this page and change the
          effective date above.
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
