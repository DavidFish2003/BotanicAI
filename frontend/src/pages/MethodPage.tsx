import React from 'react';
import { Link } from '../router';
import { generalReportUrl } from '../utils/feedback';

const SOURCES: { name: string; what: string; notes: string }[] = [
  {
    name: 'PubMed',
    what: 'Biomedical journal articles indexed by the US National Library of Medicine.',
    notes: 'The plant name must appear in the title or abstract, alongside pharmacology, phytochemistry, bioactive compounds or plant extract.',
  },
  {
    name: 'OpenAlex',
    what: 'An open index of scholarly works across all disciplines.',
    notes: 'Journal articles with an abstract, ranked by relevance.',
  },
  {
    name: 'Europe PMC',
    what: 'Life-science literature, including PubMed and PubMed Central full-text records.',
    notes: 'Exact plant name, with pharmacology, phytochemistry, bioactive compounds or plant extract.',
  },
  {
    name: 'Semantic Scholar',
    what: 'An AI-assisted index of scientific papers from the Allen Institute for AI.',
    notes: 'Papers typed as preprints are labelled. This source is rate-limited and sometimes returns nothing.',
  },
  {
    name: 'Crossref',
    what: 'Publisher metadata registered with DOIs.',
    notes: 'Journal articles that include an abstract.',
  },
  {
    name: 'bioRxiv and medRxiv',
    what: 'Preprint servers, searched through Europe PMC.',
    notes: 'Always labelled as preprints, because they have not been peer-reviewed.',
  },
];

const PARTS = ['Leaf', 'Root', 'Bark', 'Seed', 'Flower', 'Stem', 'Fruit', 'Rhizome', 'Aerial parts', 'Bulb', 'Resin', 'Whole plant'];

export const MethodPage: React.FC = () => (
  <main className="doc">
    <p className="doc-back">
      <Link to="/">Back to search</Link>
    </p>

    <header className="doc-head">
      <h1>Method</h1>
      <p className="doc-lede">
        How BotanicAI finds papers, reads them, and builds the evidence map, and where it can go wrong. Read this
        before relying on a result.
      </p>
    </header>

    <nav className="doc-toc" aria-label="On this page">
      <a href="#finding">Finding papers</a>
      <a href="#reading">Reading abstracts</a>
      <a href="#mapping">Building the map</a>
      <a href="#confidence">Extraction confidence</a>
      <a href="#limits">Limits</a>
      <a href="#errors">Reporting errors</a>
      <a href="#citing">Citing</a>
    </nav>

    <div className="doc-body">
    <section id="finding" className="doc-section">
      <h2>Finding papers</h2>
      <p>
        A search sends the plant name to six databases at the same time. Each is asked for its four most relevant
        papers that have an abstract, so a search maps up to 24 papers. Papers found in more than one database are
        merged, matching first by DOI and then by title.
      </p>
      <div className="doc-table-wrap">
        <table className="doc-table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">What it covers</th>
              <th scope="col">What BotanicAI asks for</th>
            </tr>
          </thead>
          <tbody>
            {SOURCES.map((s) => (
              <tr key={s.name}>
                <th scope="row">{s.name}</th>
                <td>{s.what}</td>
                <td>{s.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        If a database is slow or unavailable, the search continues without it. Results are kept for 24 hours, so
        repeating a search is instant but won't show papers published in the meantime.
      </p>
      <p>
        Plant names come from GBIF, the Global Biodiversity Information Facility: the accepted scientific name,
        the family, and common and local names in each language its sources record. Local names are shown for the
        languages of a region you choose, which starts from your device's time zone. As you type, the search box
        suggests scientific names from GBIF and, for a common or local name such as turmeric or ewuro, the plants
        it refers to. Those come from Wikidata and GBIF together, with plants whose name matches exactly and
        well-known plants first, under the scientific name most papers use. Only the scientific name is used to
        search the literature, and papers often use an older synonym, so a synonym can find more papers than the
        accepted name.
      </p>
    </section>

    <section id="reading" className="doc-section">
      <h2>Reading abstracts</h2>
      <p>Only the title and abstract of each paper are read, never the full text. Four things are extracted.</p>
      <dl className="method-list">
        <dt>Plant part</dt>
        <dd>
          The part mentioned most often, with mentions in the title counting double. Phrases that only look like
          plant parts, such as “stem cells” or “root mean square”, are ignored. Possible parts are {PARTS.join(', ')}.
          When no part is named, the paper goes under “Part not specified” rather than being guessed.
        </dd>
        <dt>Activities</dt>
        <dd>
          Words that describe a tested activity, such as antioxidant, anti-inflammatory or hepatoprotective, mapped
          to a fixed list of 19 activity classes. Mentioning a disease, such as inflammation or diabetes, is not
          counted as evidence of an activity.
        </dd>
        <dt>Compounds</dt>
        <dd>
          Names from a dictionary of about 120 common phytochemicals, plus specific glycoside and aglycone names
          (ending in -oside or -genin). The first four compounds of each of the first five plant parts shown are
          looked up in PubChem for their formula, weight and structure.
        </dd>
        <dt>Extract type</dt>
        <dd>Essential oil, ethanolic, methanolic, aqueous and other common extraction methods.</dd>
      </dl>
      <p>
        When a language model is enabled on the server, it reads each abstract instead, constrained to the same
        lists of parts and activities. If it fails, the rule-based reader above is used for that paper.
      </p>
    </section>

    <section id="mapping" className="doc-section">
      <h2>Building the map</h2>
      <p>
        Papers are grouped by plant part. Each row of the evidence map is a part, each column an activity, and each
        dot counts the papers in that part that report the activity. Larger dots mean more papers.
      </p>
      <p>
        An empty cell means none of the mapped papers reported that activity for that part. Because only the most
        relevant papers are mapped, it is a prompt to look further, not proof that the question is unstudied.
      </p>
    </section>

    <section id="confidence" className="doc-section">
      <h2>Extraction confidence</h2>
      <p>
        Extraction confidence measures how much structured information could be pulled from an abstract, not how
        good the science is. For the rule-based reader it starts at 35% and rises when a plant part is named (+20),
        a known compound is found (+20, or +5 for a less certain compound name), an activity is reported (+20) and
        an extract type is given (+5), up to 95%. A plant part’s score is the average of its papers.
      </p>
      <p>
        A high score does not mean a finding is true, important or replicated. Study design, sample size and whether
        the work was done in cells, animals or people all matter, and none of them are assessed.
      </p>
    </section>

    <section id="limits" className="doc-section">
      <h2>Limits</h2>
      <ul className="doc-list">
        <li>Findings that appear only in the full text are missed.</li>
        <li>
          Negative results can be mis-tagged: “showed no antioxidant activity” may still be recorded as antioxidant.
        </li>
        <li>Common names give broader, noisier results than scientific names.</li>
        <li>Papers about a compound found in the plant can appear even if the plant itself wasn’t studied.</li>
        <li>Coverage favours English-language papers with abstracts in these six databases.</li>
        <li>Nothing here assesses safety, dosage or effectiveness in people. It is not medical advice.</li>
      </ul>
    </section>

    <section id="errors" className="doc-section">
      <h2>Reporting errors</h2>
      <p>
        Every paper in a result has a “Flag an error” link. It opens a report on GitHub, already filled in with the
        plant, part, paper and what was extracted, so you only need to say what's wrong. Reports are public and need
        a free GitHub account. They are used to correct the extraction rules.
      </p>
      <p>
        For anything else, <a href={generalReportUrl('Method page')} target="_blank" rel="noopener noreferrer">report a problem</a>.
      </p>
    </section>

    <section id="citing" className="doc-section">
      <h2>Citing</h2>
      <p>
        Cite the original papers, which are linked on every result and listed in the PDF export. BotanicAI is a way
        to find and organize them, not a source in itself.
      </p>
    </section>
    </div>
  </main>
);
