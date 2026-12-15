import type { Metadata } from "next";
import { LegalPage, CONTACT_EMAIL } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
    title: "Privacy Policy",
    description: "How LinkedLoom collects, uses and deletes your data, including data from LinkedIn.",
};

export default function PrivacyPage() {
    return (
        <LegalPage title="Privacy Policy">
            <section>
                <p>
                    LinkedLoom helps you write, schedule and publish your own posts to LinkedIn. Publishing to Reddit is not currently offered (see section 4).
                    This policy explains what we collect, why, who we share it with, and how you can delete it.
                </p>
            </section>

            <section>
                <h2>1. Information we collect</h2>
                <ul>
                    <li><strong>Account data:</strong> name, email address and profile details you provide when you sign up or edit your profile.</li>
                    <li><strong>Content you create:</strong> drafts, scheduled and published posts, tone and platform settings, and images you upload or generate.</li>
                    <li>
                        <strong>AI Autopilot (research):</strong> persona settings you create (topics, feed URLs, schedule), research runs, and the drafts they
                        produce, including titles, links, dates and short quoted excerpts of the public web pages used as sources. During a run, fetched article text may also be held in server-only temporary run artifacts. These are deleted when the run ends and marked to expire after 24 hours if the run does not finish.
                    </li>
                    <li><strong>Ask LinkedLoom chats:</strong> the last messages of a conversation with the in-app assistant, and any action waiting for your confirmation, stored privately in your workspace and set to expire after 24 hours. Text you ask it about is sent to Google&apos;s AI services to produce the answer. Please don&apos;t paste passwords or API keys into the chat.</li>
                    <li><strong>Messages you send us:</strong> when you use the <a href="/contact">contact form</a>, your name, email address, topic and message (and your account ID if you&apos;re signed in). We keep them to answer you and email them to our team; we don&apos;t use them for anything else.</li>
                    <li><strong>LinkedIn connection:</strong> when you connect LinkedIn, an access token and basic profile identifiers needed to publish on your behalf.</li>
                    <li>
                        <strong>Reddit (not currently offered):</strong> if you connected Reddit before it was paused, we may still hold your Reddit username and user ID, profile icon URL,
                        OAuth access and refresh tokens, and a log of posts we submitted for you (time, subreddit and post ID).
                        We are not adding new Reddit connections or publishing to Reddit at the moment.
                    </li>
                    <li><strong>Technical data:</strong> basic usage and device information handled by our hosting and authentication providers.</li>
                </ul>
                <p className="mt-3">
                    We do <strong>not</strong> access your Reddit password, private messages, mod mail, email address, IP address, browsing history,
                    or other users&apos; content, and we do not scrape Reddit.
                </p>
            </section>

            <section>
                <h2>2. How we use it</h2>
                <ul>
                    <li>To publish and schedule posts you create or approve, only at your request (or under auto-publish, if you turned it on for a persona) and only to the accounts you connected. We keep a record of each publish attempt and its result (for example the LinkedIn post id) so a post is never sent twice.</li>
                    <li>To show you post history and analytics for your own posts.</li>
                    <li>
                        When you run research for a persona, or opt that persona into automatic research, to fetch the RSS feeds and public web pages you configured
                        (and, if you turn it on, pages found through Google Search via Gemini) and to have AI write and fact-check sourced drafts for you to review.
                        Automatic research runs before posting windows, uses LinkedLoom credits or your own AI key, and pauses when 6 drafts await review. You can turn it off for a persona or use Stop all to stop Autopilot activity. Drafts are published only when you approve them, or – if you separately turn on auto-publish for a persona and confirm it – when they pass fact-checking with a high quality score. Auto-publish is off by default, LinkedIn-only, and can be turned off at any time.
                    </li>
                    <li>
                        To use the company information you upload to Autopilot (.md or .txt files such as company details, brand guidelines or product descriptions): the text is stored privately in your workspace and parts of it are sent to the selected AI provider when drafts are written. You can turn each file off or delete it at any time. Don&apos;t upload passwords, personal data of others or confidential material you aren&apos;t allowed to share with an AI provider.
                    </li>
                    <li>To generate drafts and images with AI when you ask for it, or when you opt into automatic research. Relevant persona settings, source excerpts and draft text may be sent to the selected AI provider.</li>
                    <li>To secure the service, prevent abuse (for example, daily limits on AI use and research runs) and fix problems.</li>
                </ul>
                <p className="mt-3">
                    We do not sell your data. We do not use Reddit data, or any data obtained from Reddit, to train, fine-tune or prompt
                    machine-learning or AI models, and we do not use it for advertising, profiling, or to track or monitor other users.
                </p>
            </section>

            <section>
                <h2>3. Service providers</h2>
                <p>We share data only with providers that run the service for us:</p>
                <ul>
                    <li>Google Firebase / Google Cloud (authentication, database, file storage, hosting and server functions).</li>
                    <li>Google AI services (Gemini / Vertex AI, and Google Cloud search and ranking services) to generate text and images when you request them, to search the web when you enable web search, to rank research sources and to check drafts against their sources.</li>
                    <li>OpenAI, only if you connect your own OpenAI API key; your key is stored in Google Cloud Secret Manager and used only to run your requests.</li>
                    <li>LinkedIn, when you publish or sync through the account you connected.</li>
                </ul>
                <p className="mt-3">We may also disclose information if required by law.</p>
            </section>

            <section>
                <h2>4. Reddit (not currently offered)</h2>
                <p>
                    Publishing to Reddit through LinkedLoom is on hold. If you connected Reddit earlier, the data described in section 1 stays private to you and is used only
                    for that connection. Any use of Reddit through LinkedLoom is subject to Reddit&apos;s{" "}
                    <a href="https://www.redditinc.com/policies/user-agreement" target="_blank" rel="noreferrer">User Agreement</a>,{" "}
                    <a href="https://www.reddit.com/policies/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</a> and{" "}
                    <a href="https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy" target="_blank" rel="noreferrer">Responsible Builder Policy</a>.
                    Posts you published on Reddit are public and governed by Reddit and the rules of each subreddit.
                </p>
            </section>

            <section>
                <h2>5. Retention and deletion</h2>
                <ul>
                    <li>
                        <strong>Reddit data:</strong> if you connected Reddit earlier and want it removed, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                        We revoke your tokens at Reddit and delete your stored Reddit credentials, Reddit post log and the linked username.
                    </li>
                    <li>You can revoke LinkedLoom&apos;s access at any time at <a href="https://www.reddit.com/prefs/apps" target="_blank" rel="noreferrer">reddit.com/prefs/apps</a>.</li>
                    <li>You can delete drafts and posts inside the app.</li>
                    <li>Temporary fetched article text in server-only research artifacts is deleted when its run ends; unfinished-run artifacts are marked to expire after 24 hours.</li>
                    <li>
                        To delete your whole account and all associated data, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                        We will process verified requests within 30 days.
                    </li>
                </ul>
                <p className="mt-3">We keep account data while your account is active and delete it after you close your account, except where we must keep it by law.</p>
            </section>

            <section>
                <h2>6. Security</h2>
                <p>
                    OAuth tokens are stored server-side and are not accessible from your browser. Access to your data is restricted to you and our backend.
                    No system is perfectly secure, but we work to protect your information.
                </p>
            </section>

            <section>
                <h2>7. Your rights</h2>
                <p>
                    Depending on where you live, you may have the right to access, correct, export or delete your data and to object to certain
                    processing. Contact us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                </p>
            </section>

            <section>
                <h2>8. Children</h2>
                <p>LinkedLoom is not intended for anyone under 16 and we do not knowingly collect their data.</p>
            </section>

            <section>
                <h2>9. Changes and contact</h2>
                <p>
                    We may update this policy and will change the date above when we do. Questions:{" "}
                    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                </p>
            </section>
        </LegalPage>
    );
}
