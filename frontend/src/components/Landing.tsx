import React from 'react';
import { SOURCES } from '../constants';
import { Link } from '../router';
import { generalReportUrl } from '../utils/feedback';

const sourceList = `${SOURCES.slice(0, -1).join(', ')} and ${SOURCES[SOURCES.length - 1]}`;

export const HowItWorks: React.FC = () => (
  <section id="how-it-works" className="landing-section" aria-labelledby="how-title">
    <h2 id="how-title">From a plant name to a map of its literature</h2>
    <ol id="tour-how-it-works" className="steps">
      <li>
        <h3>Search six databases at once</h3>
        <p>
          {sourceList} are queried together for papers on the plant. Duplicates found in more than one
          database are merged.
        </p>
      </li>
      <li>
        <h3>Read each abstract</h3>
        <p>
          The plant part studied, the compounds named, the activities tested and the type of extract are
          pulled from each title and abstract. Named compounds are looked up in PubChem.
        </p>
      </li>
      <li>
        <h3>Map findings by plant part</h3>
        <p>
          Findings are grouped by leaf, root, bark, seed and the rest, so you can see where the evidence
          is concentrated and which parts and activities nobody has reported yet.
        </p>
      </li>
    </ol>
  </section>
);

export const Audience: React.FC = () => (
  <section className="landing-section" aria-labelledby="audience-title">
    <h2 id="audience-title">Made for natural-products research</h2>
    <div className="audience">
      <ul>
        <li>Scope a plant before choosing which part, extract or assay to study</li>
        <li>Build the literature review for a thesis chapter or a paper's introduction</li>
        <li>Find plant parts and activities that haven't been reported yet</li>
        <li>Export a part's papers and abstracts as a PDF for your notes</li>
      </ul>
      <aside className="not-for">
        <h3>Not a guide to treatment</h3>
        <p>
          BotanicAI summarizes what published papers report. It does not assess safety, dosage or whether a
          plant works in people. Talk to a qualified clinician before using any plant medicinally.
        </p>
      </aside>
    </div>
  </section>
);

export const MethodSummary: React.FC = () => (
  <section id="method" className="landing-section" aria-labelledby="method-title">
    <h2 id="method-title">Method and limits</h2>
    <p className="section-lede">
      A first map of a plant's literature, built in seconds. Read the papers before you rely on a finding.
    </p>
    <dl id="tour-method" className="method-list">
      <dt>Coverage</dt>
      <dd>
        Each search maps up to 24 of the most relevant papers that have abstracts. It is a starting point, not a
        systematic review.
      </dd>
      <dt>Extraction</dt>
      <dd>
        Findings come from text-mining titles and abstracts, so results from the full text are missed, and a
        negative result can be mis-tagged.
      </dd>
      <dt>Extraction confidence</dt>
      <dd>How much could be extracted from the abstracts, not the strength of the evidence.</dd>
    </dl>
    <p className="section-more">
      <Link to="/method">Read the full method</Link>
    </p>
  </section>
);

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: 'Is this medical advice?',
    a: 'No. BotanicAI summarizes what research papers report, mostly from laboratory and animal studies. It does not tell you whether a plant is safe or effective for anyone to take.',
  },
  {
    q: 'How accurate are the results?',
    a: 'Extraction is automated, so expect some errors: a missed compound, a misread plant part, or an activity tagged from a negative result. Every finding links to its paper so you can check it.',
  },
  {
    q: 'What should I search for?',
    a: 'Type a scientific name, or a common or local name such as turmeric or ewuro, and pick the plant from the suggestions. The literature is searched by scientific name, which gives the most precise results. A genus on its own, such as Curcuma, also works but returns broader results.',
  },
  {
    q: 'Can I cite BotanicAI?',
    a: 'Cite the original papers, which are linked on every result and included in the PDF. BotanicAI is a way to find and organize them.',
  },
  {
    q: 'Why don’t I see every paper on this plant?',
    a: 'Each search maps the most relevant papers from each database rather than all of them, so results stay fast and readable. Searching a more specific term can surface different papers.',
  },
];

export const Faq: React.FC = () => (
  <section id="faq" className="landing-section" aria-labelledby="faq-title">
    <h2 id="faq-title">Questions</h2>
    <div className="faq">
      {FAQ_ITEMS.map((item) => (
        <details key={item.q}>
          <summary>{item.q}</summary>
          <p>{item.a}</p>
        </details>
      ))}
    </div>
  </section>
);

export const SiteFooter: React.FC = () => (
  <footer className="site-footer">
    <span>BotanicAI is a research tool. It summarizes published literature and is not medical advice.</span>
    <span className="footer-links">
      <Link to="/method">Method</Link>
      <a href={generalReportUrl()} target="_blank" rel="noopener noreferrer">
        Report a problem
      </a>
    </span>
    <span className="footer-sources">Literature from {sourceList}. Compound data from PubChem.</span>
  </footer>
);
