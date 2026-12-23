import importedArticles from './importedArticles.json';

const CURATED_ARTICLES = [
  {
    id: 'what-is-cbc-blood-test',
    slug: 'what-is-cbc-blood-test',
    title: 'What is a Complete Blood Count (CBC) test?',
    summary: 'Discover what CBC measures (RBC, WBC, Hemoglobin, Platelets), normal reference ranges, and how to prepare.',
    category: 'Diagnostics',
    readTime: '4 min read',
    publishedDate: 'September 12, 2025',
    author: 'Dr. Ananya Sharma, MD Pathology',
    verified: true,
    isFeatured: true,
    image: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=1200&q=85',
    keyTakeaways: [
      'Evaluates overall cellular health including oxygen carriage and immune function.',
      'Measures 24+ blood parameters (RBC, WBC, Hemoglobin, Hematocrit, Platelets).',
      'No fasting required unless ordered alongside lipid or glucose tests.'
    ],
    relatedTest: 'CBC Test (Complete Blood Count)',
    faqs: [
      {
        q: 'Do I need to fast before a Complete Blood Count (CBC) test?',
        a: 'No. A standalone CBC test does not require fasting. However, if your doctor has ordered it alongside Fasting Blood Sugar or a Lipid Profile, you will need to fast for 8–12 hours.'
      },
      {
        q: 'How long does it take to get CBC test results?',
        a: 'Digital CBC reports are typically available within 12–24 hours after home sample collection.'
      },
      {
        q: 'Can a CBC test detect infection or anemia?',
        a: 'Yes. Elevated White Blood Cell (WBC) counts often point toward infection or inflammation, while low Hemoglobin or Red Blood Cell (RBC) levels help identify anemia.'
      }
    ],
    content: `
      <h2>Understanding the Complete Blood Count (CBC)</h2>
      <p>A Complete Blood Count (CBC) is one of the most fundamental blood tests recommended by physicians. It evaluates the cells circulating in your bloodstream—red blood cells, white blood cells, and platelets—giving your doctor an immediate snapshot of oxygen delivery, immune response, and clotting health.</p>

      <h2>CBC Parameters &amp; Normal Reference Ranges</h2>
      <p>Standard adult reference ranges may vary slightly by laboratory analyzer, age, and sex. Use the table below as a general clinical guide when reviewing your report with a physician:</p>
      <table>
        <thead>
          <tr>
            <th>Parameter</th>
            <th>Typical Adult Range</th>
            <th>What It Evaluates</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Hemoglobin (Hb)</strong></td>
            <td>Men: 13.5–17.5 g/dL<br />Women: 12.0–15.5 g/dL</td>
            <td>Oxygen-carrying protein in red blood cells; low levels indicate anemia.</td>
          </tr>
          <tr>
            <td><strong>Red Blood Cells (RBC)</strong></td>
            <td>Men: 4.5–5.9 million/µL<br />Women: 4.1–5.1 million/µL</td>
            <td>Total red blood cell count responsible for transporting oxygen to tissues.</td>
          </tr>
          <tr>
            <td><strong>White Blood Cells (WBC)</strong></td>
            <td>4,000–11,000 cells/µL</td>
            <td>Immune defense cells; elevated counts may indicate infection or inflammation.</td>
          </tr>
          <tr>
            <td><strong>Hematocrit (PCV)</strong></td>
            <td>Men: 41%–50%<br />Women: 36%–44%</td>
            <td>Percentage of total blood volume made up of red blood cells.</td>
          </tr>
          <tr>
            <td><strong>Platelets (Plt)</strong></td>
            <td>150,000–450,000 /µL</td>
            <td>Cell fragments essential for normal blood clotting and bleeding control.</td>
          </tr>
        </tbody>
      </table>

      <h2>When Does a Doctor Order a CBC Test?</h2>
      <ul>
        <li><strong>Routine Preventive Checkups:</strong> Baseline screening during annual wellness visits.</li>
        <li><strong>Unexplained Symptoms:</strong> Persistent fatigue, weakness, dizziness, fever, or frequent bruising.</li>
        <li><strong>Infection &amp; Dengue/Viral Monitoring:</strong> Tracking platelet and WBC trends during acute fever.</li>
        <li><strong>Pre-Surgical Evaluation:</strong> Confirming safe hemoglobin and platelet levels before procedures.</li>
      </ul>

      <h2>How to Prepare for Home Sample Collection</h2>
      <p>No fasting is required for a standalone CBC. Drink 1–2 glasses of plain water 30 minutes before your phlebotomist arrives so your veins remain well hydrated for a quick, comfortable draw.</p>
    `
  },
  {
    id: 'what-does-hba1c-measure',
    slug: 'what-does-hba1c-measure',
    title: 'What does an HbA1c test measure & why it matters?',
    summary: 'Understand how HbA1c tracks 3-month average blood glucose levels and why it is the gold standard for diabetes screening.',
    category: 'Preventive Health',
    readTime: '5 min read',
    publishedDate: 'August 28, 2025',
    author: 'Dr. Rajesh Varma, Endocrinologist',
    verified: true,
    isFeatured: false,
    image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1200&q=85',
    keyTakeaways: [
      'Provides a 90-day average of blood sugar levels.',
      'Normal level is below 5.7%; Prediabetes is 5.7% to 6.4%.',
      'Does not require morning fasting.'
    ],
    relatedTest: 'HbA1c Diabetes Profile',
    faqs: [
      {
        q: 'Is fasting required for an HbA1c blood test?',
        a: 'No. Because HbA1c measures glycated hemoglobin accumulated over 2–3 months, food eaten on the day of the test does not affect the result.'
      },
      {
        q: 'How often should someone with diabetes check HbA1c?',
        a: 'Doctors generally recommend repeating HbA1c every 3 months if medications or insulin doses are being adjusted, or every 6 months when blood sugar is stable.'
      },
      {
        q: 'What is a good target HbA1c for most adults with diabetes?',
        a: 'For most non-pregnant adults with diabetes, clinical guidelines target an HbA1c below 7.0%, though your doctor may personalize this target based on age and health history.'
      }
    ],
    content: `
      <h2>Decoding the HbA1c (Glycated Hemoglobin) Test</h2>
      <p>The Hemoglobin A1c (HbA1c) test measures your average blood glucose levels over the past 2 to 3 months. Unlike a single fasting blood sugar reading—which only captures sugar levels at one moment—HbA1c reveals long-term glycemic control.</p>

      <h2>How the HbA1c Mechanism Works</h2>
      <p>When glucose circulates in your bloodstream, a fraction binds naturally to hemoglobin inside red blood cells. Since red blood cells circulate for roughly 90 to 120 days, measuring the percentage of glycated hemoglobin gives an accurate 3-month average of your blood sugar exposure.</p>

      <h2>HbA1c Reference Ranges &amp; Estimated Average Glucose (eAG)</h2>
      <table>
        <thead>
          <tr>
            <th>Diagnostic Category</th>
            <th>HbA1c (%)</th>
            <th>Estimated Average Glucose (mg/dL)</th>
            <th>Recommended Next Step</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Normal</strong></td>
            <td>Below 5.7%</td>
            <td>Under 117 mg/dL</td>
            <td>Continue annual preventive screening and balanced lifestyle.</td>
          </tr>
          <tr>
            <td><strong>Prediabetes</strong></td>
            <td>5.7% – 6.4%</td>
            <td>117 – 137 mg/dL</td>
            <td>Dietary optimization, regular exercise, and 6-month re-testing.</td>
          </tr>
          <tr>
            <td><strong>Diabetes Range</strong></td>
            <td>6.5% or higher</td>
            <td>140 mg/dL or higher</td>
            <td>Physician consultation for structured treatment and 3-month tracking.</td>
          </tr>
        </tbody>
      </table>

      <h2>Who Should Get an HbA1c Test?</h2>
      <ul>
        <li>Adults aged 30+ as part of an annual preventive health checkup.</li>
        <li>Individuals with a family history of Type 2 diabetes, PCOS, or elevated BMI.</li>
        <li>Patients experiencing increased thirst, frequent urination, or unexplained fatigue.</li>
        <li>Anyone already managing diabetes who needs to evaluate medication effectiveness.</li>
      </ul>
    `
  },
  {
    id: 'full-body-checkup-guide',
    slug: 'full-body-checkup-guide',
    title: 'What should a complete full-body checkup include?',
    summary: 'A comprehensive medical guide covering organ function, metabolic panels, thyroid, and vitamin deficiency screening.',
    category: 'Wellness & Screening',
    readTime: '6 min read',
    publishedDate: 'July 19, 2025',
    author: 'Dr. Kavita Rao, General Physician',
    verified: true,
    isFeatured: false,
    image: 'https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=1200&q=85',
    keyTakeaways: [
      'Evaluates liver (LFT), kidney (KFT), thyroid, and cardiac biomarkers.',
      'Includes Vitamin D3 & B12 screening for energy and bone density.',
      'Requires 10-12 hours overnight fasting.'
    ],
    relatedTest: 'Full Body Preventive Profile',
    faqs: [
      {
        q: 'How often should I book a full-body health checkup?',
        a: 'Healthy adults under 35 should screen once every 12 months. Adults over 35 or those with hypertension, diabetes, or thyroid conditions may benefit from screening every 6–12 months.'
      },
      {
        q: 'Can I drink water during the 10–12 hour fasting window?',
        a: 'Yes, plain water is encouraged. Avoid tea, coffee, milk, juice, and alcohol during the fasting period.'
      }
    ],
    content: `
      <h2>Why Preventive Full-Body Screening Matters</h2>
      <p>Many metabolic, liver, kidney, and hormonal imbalances develop silently for years before causing noticeable symptoms. A well-structured annual full-body checkup detects early shifts so you and your doctor can act proactively.</p>

      <h2>Core Panels Every Comprehensive Checkup Should Include</h2>
      <table>
        <thead>
          <tr>
            <th>Panel Name</th>
            <th>Key Biomarkers</th>
            <th>Primary Organ / System Assessed</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Complete Blood Count (CBC)</strong></td>
            <td>Hemoglobin, RBC, WBC, Platelets</td>
            <td>Anemia, immunity, and blood cell health</td>
          </tr>
          <tr>
            <td><strong>Diabetes &amp; Metabolic</strong></td>
            <td>Fasting Glucose, HbA1c</td>
            <td>Short-term &amp; 3-month blood sugar control</td>
          </tr>
          <tr>
            <td><strong>Lipid Profile</strong></td>
            <td>Total Cholesterol, HDL, LDL, Triglycerides</td>
            <td>Cardiovascular &amp; arterial plaque risk</td>
          </tr>
          <tr>
            <td><strong>Liver Function (LFT)</strong></td>
            <td>SGOT, SGPT, Bilirubin, Albumin, ALP</td>
            <td>Liver enzyme activity &amp; protein synthesis</td>
          </tr>
          <tr>
            <td><strong>Kidney Function (KFT)</strong></td>
            <td>Creatinine, BUN, Uric Acid, Electrolytes</td>
            <td>Renal filtration &amp; hydration balance</td>
          </tr>
          <tr>
            <td><strong>Thyroid &amp; Vitamins</strong></td>
            <td>TSH, T3, T4, Vitamin D3, Vitamin B12</td>
            <td>Metabolism, bone strength, and nerve energy</td>
          </tr>
        </tbody>
      </table>

      <h2>Preparation Checklist for Accurate Results</h2>
      <ol>
        <li>Fast for 10–12 hours overnight before morning home sample collection.</li>
        <li>Stay hydrated with plain water prior to blood draw.</li>
        <li>Avoid alcohol and heavy, high-fat meals for 24 hours before the test.</li>
        <li>Keep a list of current supplements or prescription medications ready for your Care Manager.</li>
      </ol>
    `
  },
  {
    id: 'how-to-prepare-for-blood-test',
    slug: 'how-to-prepare-for-blood-test',
    title: 'How to prepare for a home blood test: Do\'s & Don\'ts',
    summary: 'Essential guidelines on fasting, hydration, medication timing, and rest before your phlebotomist sample collection.',
    category: 'Patient Guide',
    readTime: '3 min read',
    publishedDate: 'June 10, 2025',
    author: 'Care Coordination Team',
    verified: true,
    isFeatured: false,
    image: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=1200&q=85',
    keyTakeaways: [
      'Fast 8–12 hours for lipid and blood glucose tests.',
      'Drink plenty of plain water to ensure vein plumpness.',
      'Inform phlebotomist of any routine medications.'
    ],
    relatedTest: 'Home Sample Collection Guide',
    faqs: [
      {
        q: 'Does black coffee or green tea break a fast for blood tests?',
        a: 'Yes. Even unsweetened coffee or tea contains compounds and caffeine that can temporarily alter blood glucose, insulin, and lipid readings. Stick strictly to plain water.'
      },
      {
        q: 'Should I take my thyroid or blood pressure medicine before the test?',
        a: 'In most cases, blood pressure medication is taken as scheduled with water, while thyroid hormone (levothyroxine) is often taken right after the blood draw. Always follow your prescribing doctor’s advice.'
      }
    ],
    content: `
      <h2>Preparing for Accurate Home Sample Collection</h2>
      <p>Simple pre-test steps prevent false fluctuations in glucose, lipid, and hormone levels—ensuring your laboratory report is reliable on the very first draw.</p>

      <h2>Quick Do&apos;s &amp; Don&apos;ts Before Your Phlebotomist Arrives</h2>
      <table>
        <thead>
          <tr>
            <th>Category</th>
            <th>Do&apos;s (Recommended)</th>
            <th>Don&apos;ts (Avoid)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Fasting</strong></td>
            <td>Fast 8–12 hours for Lipid Profile, FBS, or Full Body Checkups.</td>
            <td>Do not consume tea, coffee, milk, chewing gum, or snacks during fasting.</td>
          </tr>
          <tr>
            <td><strong>Hydration</strong></td>
            <td>Drink 1–2 glasses of plain water 30 minutes before collection.</td>
            <td>Avoid sugary drinks, energy drinks, or dehydration.</td>
          </tr>
          <tr>
            <td><strong>Exercise</strong></td>
            <td>Rest calmly for 10–15 minutes before the blood draw.</td>
            <td>Avoid intense gym workouts or running right before sample collection.</td>
          </tr>
          <tr>
            <td><strong>Medications</strong></td>
            <td>Inform the phlebotomist of blood thinners, insulin, or thyroid tablets.</td>
            <td>Do not stop essential prescribed medicines without consulting your doctor.</td>
          </tr>
        </tbody>
      </table>

      <h2>What to Expect During Home Collection</h2>
      <ul>
        <li>Verified, uniformed phlebotomist arrives within your chosen morning slot.</li>
        <li>Single-use sterile vacutainer needles and barcoded vials are opened in front of you.</li>
        <li>Samples travel in temperature-monitored cold-chain boxes directly to our NABL-accredited partner lab.</li>
      </ul>
    `
  },
  {
    id: 'understanding-lipid-profile',
    slug: 'understanding-lipid-profile',
    title: 'Understanding Lipid Profile: Good vs Bad Cholesterol',
    summary: 'Learn what HDL, LDL, VLDL, and Triglycerides mean for your long-term cardiovascular health.',
    category: 'Preventive Health',
    readTime: '5 min read',
    publishedDate: 'May 04, 2025',
    author: 'Dr. Suresh Mehta, Cardiologist',
    verified: true,
    isFeatured: false,
    image: 'https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?auto=format&fit=crop&w=1200&q=85',
    keyTakeaways: [
      'HDL is protective (Good Cholesterol); LDL can form arterial plaque.',
      'Triglycerides reflect dietary fats and metabolic activity.',
      'Requires 12 hours overnight fasting for precise measurement.'
    ],
    relatedTest: 'Lipid & Cardiac Profile',
    faqs: [
      {
        q: 'Why is 10–12 hours of fasting recommended for a Lipid Profile?',
        a: 'Recent meals—especially fats and refined carbohydrates—temporarily spike triglyceride levels, which can skew calculated LDL cholesterol values.'
      },
      {
        q: 'Can lifestyle changes improve HDL and lower LDL naturally?',
        a: 'Yes. Regular aerobic exercise, reducing trans fats and refined sugars, increasing soluble fiber, and maintaining a healthy weight significantly improve lipid ratios.'
      }
    ],
    content: `
      <h2>Understanding Your Lipid Panel</h2>
      <p>A Lipid Profile measures cholesterol and triglyceride fats circulating in your blood. Tracking these numbers helps your cardiologist or physician assess long-term cardiovascular risk long before symptoms appear.</p>

      <h2>Lipid Profile Reference Ranges</h2>
      <table>
        <thead>
          <tr>
            <th>Biomarker</th>
            <th>Desirable / Optimal Level</th>
            <th>Clinical Meaning</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Total Cholesterol</strong></td>
            <td>Below 200 mg/dL</td>
            <td>Combined measure of all cholesterol fractions in the blood.</td>
          </tr>
          <tr>
            <td><strong>LDL Cholesterol ("Bad")</strong></td>
            <td>Below 100 mg/dL</td>
            <td>Excess LDL can deposit along artery walls, narrowing blood flow over time.</td>
          </tr>
          <tr>
            <td><strong>HDL Cholesterol ("Good")</strong></td>
            <td>Men: &ge; 40 mg/dL<br />Women: &ge; 50 mg/dL</td>
            <td>Protective lipoprotein that clears excess cholesterol back to the liver.</td>
          </tr>
          <tr>
            <td><strong>Triglycerides</strong></td>
            <td>Below 150 mg/dL</td>
            <td>Stored energy fats influenced by sugar intake, alcohol, and metabolic health.</td>
          </tr>
          <tr>
            <td><strong>VLDL Cholesterol</strong></td>
            <td>Below 30 mg/dL</td>
            <td>Carries triglycerides through the bloodstream; elevated alongside high triglycerides.</td>
          </tr>
        </tbody>
      </table>

      <h2>Who Needs Regular Lipid Screening?</h2>
      <ul>
        <li>Adults aged 25+ for baseline cardiovascular risk profiling.</li>
        <li>Individuals with diabetes, high blood pressure, smoking history, or family history of heart disease.</li>
        <li>Patients already on lipid-lowering therapy to monitor treatment response.</li>
      </ul>
    `
  }
];

export const HEALTH_ARTICLES = [...CURATED_ARTICLES, ...importedArticles];

export const ARTICLE_CATEGORIES = [
  'All',
  ...Array.from(new Set(HEALTH_ARTICLES.map((a) => a.category).filter(Boolean))),
];
