export const PATIENT_BOOKING_GUIDE = {
  slug: '/important-information-before-booking',
  eyebrow: 'Patient Information',
  title: 'Important Information Before Booking',
  subtitle: 'Important Information Before Booking a Lab Test or Radiology Scan',
  intro: [
    'At Health Express, we want you to be properly informed before booking a diagnostic test or imaging procedure. A little preparation can help avoid unnecessary delays, repeat appointments and specimen or imaging quality issues.',
    'Preparation requirements vary depending on the investigation, the specimen being collected, the imaging technique and the diagnostic centre. Some tests require fasting or specific collection instructions, while others require no special preparation.',
    'Always follow the instructions provided by your prescribing doctor and the diagnostic centre performing your test. If you are unsure about any requirement, speak to a Health Express Health Manager before confirming your appointment.'
  ],
  sections: [
    {
      id: 'prescription',
      number: '1',
      title: 'Keep Your Prescription or Medical Order Ready',
      paragraphs: [
        'If your doctor has recommended an investigation, keep the prescription, medical order or referral available when booking.'
      ],
      subheading: 'Before confirming, check that:',
      bullets: [
        'The test or scan name matches what your doctor has prescribed.',
        'The correct body part, side or region is specified wherever applicable.',
        'Any requested imaging views, sequences, protocol or contrast requirements are clearly mentioned, if available.',
        'All tests in a prescribed panel or package have been included.',
        'You have informed us if the prescription contains handwritten, abbreviated or unclear test names.'
      ],
      closing: [
        'For radiology investigations, the exact examination matters. For example, an X-ray of the right knee is different from an X-ray of the left knee, and an ultrasound of the abdomen is not necessarily the same as a complete abdomen and pelvis study.',
        'If you do not have a prescription, let us know. We can help coordinate the booking process, but the need for a medical referral or prescription depends on the investigation and provider.'
      ]
    },
    {
      id: 'fasting',
      number: '2',
      title: 'Fasting and Food Restrictions',
      paragraphs: [
        'Do not assume that every blood test requires fasting.',
        "Some laboratory investigations require fasting, while many can be performed without it. The required fasting period, if any, depends on the specific test and the laboratory's protocol."
      ],
      subheading: 'If fasting is required:',
      bullets: [
        'Confirm the exact number of hours with the diagnostic centre.',
        'Ask whether plain water is permitted.',
        'Do not consume food, tea, coffee, juice, soft drinks or other beverages unless the provider specifically permits them.',
        'Avoid chewing gum, smoking and strenuous exercise during the fasting period if instructed.',
        'Inform the collection professional if you accidentally eat or drink something that breaks the fast.'
      ],
      closing: [
        'Do not fast unnecessarily. Prolonged or unnecessary fasting can be unsuitable for some people, particularly those with diabetes, certain medical conditions, or medicines that must be taken with food.',
        'For radiology: Some scans, particularly certain abdominal examinations and contrast-enhanced procedures, may require restrictions on food or fluids. Other scans do not. Follow the preparation instructions for the exact scan being booked.'
      ]
    },
    {
      id: 'medicines',
      number: '3',
      title: 'Medicines, Vitamins and Supplements',
      paragraphs: [
        'Tell your doctor or diagnostic centre about all medicines and supplements you currently take, including:'
      ],
      bullets: [
        'Prescription medicines',
        'Diabetes and blood pressure medicines',
        'Thyroid medicines',
        'Blood thinners and anticoagulants',
        'Hormonal medicines',
        'Vitamins and minerals',
        'Herbal products and nutritional supplements',
        'Biotin (Vitamin B7), including hair, skin and nail supplements'
      ],
      closing: [
        'Certain medicines and supplements can affect laboratory measurements or influence preparation for an imaging procedure.',
        'Do not stop, skip, delay or change the dose of any prescribed medicine on your own. If a medicine needs to be adjusted before a test or scan, this must be confirmed by your treating doctor or the appropriate medical professional.',
        'For some laboratory tests, biotin can interfere with certain assay methods, including some hormone and cardiac marker tests. Inform the provider if you take it and ask whether any specific instructions apply.',
        'For imaging procedures, do not discontinue medication unless the radiology centre or your treating doctor specifically instructs you to do so.'
      ]
    },
    {
      id: 'conditions',
      number: '4',
      title: 'Inform Us About Existing Medical Conditions',
      paragraphs: [
        'Before booking, disclose any medical condition that could affect preparation, specimen collection, contrast administration or the ability to complete an imaging examination. This may include:'
      ],
      bullets: [
        'Diabetes or blood sugar disorders',
        'Kidney or liver disease',
        'Heart disease or heart failure',
        'Thyroid disorders',
        'Asthma or significant allergies',
        'Bleeding or clotting disorders',
        'Recent surgery or hospitalisation',
        'Current infections or fever',
        'Difficulty lying flat, remaining still or holding your breath',
        'Severe anxiety or claustrophobia'
      ],
      closing: [
        'For contrast-enhanced CT or MRI examinations, the radiology team may need additional information about kidney function, previous contrast reactions and other relevant medical conditions. They will determine whether further assessment or blood tests are required.'
      ]
    },
    {
      id: 'pregnancy',
      number: '5',
      title: 'Pregnancy, Breastfeeding and Menstrual Information',
      paragraphs: [
        'If you are pregnant, suspect that you may be pregnant, are trying to conceive, or are breastfeeding, inform your doctor and the diagnostic centre before booking.',
        'This is particularly important for imaging examinations that use ionising radiation, such as X-rays, CT scans and fluoroscopy.'
      ],
      bullets: [
        'Do not conceal a possible pregnancy before an imaging examination.',
        'The doctor and radiologist will assess the clinical need, the area being examined and whether an alternative examination is appropriate.',
        'MRI and ultrasound do not use ionising radiation, but pregnancy-related precautions and contrast decisions may still apply.',
        'Contrast agents during pregnancy require individual assessment by the treating doctor and radiologist.',
        'Breastfeeding instructions, if any, depend on the specific imaging agent or procedure.'
      ],
      closing: [
        'For certain hormonal, fertility, reproductive and gynaecological investigations, the day of your menstrual cycle may affect the timing or interpretation of the test. Mention your last menstrual period and cycle details when asked.',
        'Do not cancel a medically necessary examination solely because you may be pregnant. Contact your doctor and the radiology team so they can assess the safest appropriate approach.'
      ]
    },
    {
      id: 'lab-specimens',
      number: '6',
      title: 'Laboratory Tests: Specimen Collection Requirements',
      paragraphs: [
        'Different laboratory investigations require different types of specimens. The correct specimen, collection method, container and handling conditions are essential.'
      ],
      subsections: [
        {
          title: 'Blood tests',
          bullets: [
            'Wear clothing that allows easy access to your arm.',
            'Drink plain water if permitted by your test instructions; adequate hydration may make blood collection easier.',
            'Inform the phlebotomist if you have a history of fainting, difficult blood draws, bleeding problems or a tendency to bruise.',
            'If you have been instructed to rest before collection, follow that instruction.',
            'Tell the collection professional if you have not followed the prescribed fasting or preparation instructions.',
            'A small amount of discomfort, tenderness or bruising may occur after blood collection.'
          ]
        },
        {
          title: 'Urine tests',
          text: 'Urine tests may require a random sample, first-morning sample, midstream clean-catch sample or a timed collection. Before collection, confirm:',
          bullets: [
            'Whether the sample should be collected first thing in the morning.',
            'Whether a clean-catch, midstream sample is required.',
            'Whether a sterile container is necessary.',
            'Whether the sample must be collected at home or at the diagnostic centre.',
            'How soon it must reach the laboratory and whether refrigeration or other storage instructions apply.'
          ],
          note: 'For a midstream clean-catch sample, follow the hygiene and collection instructions provided by the laboratory. Avoid touching the inside of the container or its lid.'
        },
        {
          title: '24-hour urine collection',
          text: 'Some investigations require urine to be collected over a complete 24-hour period. The laboratory must provide the collection container and exact instructions, which generally include recording the start time, discarding the first urine at the start, collecting all subsequent urine, and including the final sample at the specified end time. Missing even one collection during the period may affect the reliability of the result.'
        },
        {
          title: 'Stool samples',
          bullets: [
            'Avoid mixing the sample with urine, toilet water or cleaning products.',
            'Use the container supplied or approved by the laboratory.',
            'Follow the instructions for the required sample quantity and deliver the specimen within the specified time.',
            'Ask whether refrigeration, special transport, or dietary/medication restrictions apply.'
          ]
        },
        {
          title: 'Swabs, sputum and other specimens',
          text: 'Throat, nasal, wound, genital, sputum and other specimens may require specific collection timing and technique (such as before starting antimicrobial treatment or avoiding mouthwash/topical products). Do not collect these specimens yourself unless the laboratory has specifically instructed you to do so.'
        },
        {
          title: 'Semen analysis and other specialised tests',
          text: 'Semen analysis and certain specialised investigations may require a specified period of abstinence, a particular collection container, and strict timing and transport conditions. Confirm whether the sample must be produced at the centre or can be collected at home.'
        }
      ],
      closing: [
        'Important: Never use a generic specimen collection instruction for every test. Confirm the exact specimen type, collection method, container, timing, storage and transport requirements before proceeding.'
      ]
    },
    {
      id: 'radiology',
      number: '7',
      title: 'Radiology and Imaging: What to Know Before Your Appointment',
      paragraphs: [
        'Radiology preparation depends on the type of imaging examination and the body part being examined.'
      ],
      subsections: [
        {
          title: 'X-ray',
          bullets: [
            'Most routine X-rays require little or no special preparation. Wear comfortable clothing.',
            'You may be asked to remove jewellery, watches, metal accessories or clothing with metal components.',
            'Inform the radiology team if you are pregnant or may be pregnant and follow positioning instructions.'
          ]
        },
        {
          title: 'Ultrasound',
          bullets: [
            'Some abdominal or gallbladder ultrasound examinations require fasting.',
            'Some pelvic or urinary bladder examinations require a full bladder; others require no special preparation.',
            'Do not drink excessive water or fast unless instructed. Confirm exact timing of any food or fluid restrictions.'
          ]
        },
        {
          title: 'CT scan',
          bullets: [
            'Confirm whether oral or intravenous contrast will be used and how it will be administered.',
            'Inform the centre about kidney disease, diabetes, previous contrast reactions and relevant allergies.',
            'Share any recent kidney function reports if requested and inform the team if you are or may be pregnant.'
          ]
        },
        {
          title: 'MRI scan',
          text: 'MRI uses a strong magnetic field. Safety screening is essential before entering the MRI room. Inform the radiology team if you have:',
          bullets: [
            'A pacemaker or implantable cardiac device, cochlear implants, aneurysm clips or drug pumps',
            'Metal fragments or a history of metal injury, particularly involving the eyes',
            'Orthopaedic implants, joint replacements, surgical hardware, tattoos or medication patches'
          ],
          note: 'Some implants are MRI-safe or MRI-conditional only under specific conditions. Bring your implant card if you have one, remove all metallic/electronic items, and inform the centre if you experience claustrophobia.'
        },
        {
          title: 'Mammography',
          bullets: [
            'Inform the centre if you are pregnant, breastfeeding, have breast implants, symptoms or previous breast surgery.',
            'Bring previous mammograms and breast imaging reports, if available.',
            'Avoid applying deodorant, powder, lotion or cream around the breasts and underarms on the day of the exam unless advised otherwise.'
          ]
        },
        {
          title: 'Contrast-enhanced imaging',
          bullets: [
            'Always disclose any previous reaction to imaging contrast agents, kidney disease, diabetes medicines, thyroid disease, asthma, significant allergies or pregnancy.',
            'The type of contrast, need for kidney function testing and fasting depend on the examination and radiologist assessment.'
          ]
        }
      ]
    },
    {
      id: 'previous-records',
      number: '8',
      title: 'Previous Reports, Scans and Medical Records',
      paragraphs: [
        'Bring or share relevant medical records when booking or attending your appointment:'
      ],
      bullets: [
        'Previous laboratory reports and earlier X-ray, ultrasound, CT or MRI reports',
        'Previous imaging images or digital copies, where available',
        'Histopathology or biopsy reports and discharge summaries',
        'Relevant prescriptions, treatment records, kidney function reports and implant identification cards'
      ],
      closing: [
        'Previous imaging is particularly useful when the radiologist needs to compare current findings with earlier examinations. If you had the same test recently, inform your doctor and the diagnostic centre.'
      ]
    },
    {
      id: 'assistance',
      number: '9',
      title: 'Children, Elderly Patients and People Requiring Assistance',
      paragraphs: [
        'If the appointment is for an infant, child, elderly person or someone requiring mobility or communication assistance, please mention during booking if the patient:'
      ],
      bullets: [
        'Requires a wheelchair or mobility assistance or has difficulty standing, lying flat or remaining still',
        'Has hearing, speech, vision, communication, developmental or sensory needs',
        'May require sedation for an imaging procedure or has a history of fainting during blood draws'
      ],
      closing: [
        'For children, preparation instructions differ from adults — never apply adult fasting instructions to an infant or child. If sedation or anaesthesia is planned, the facility will provide separate food, fluid and accompaniment instructions.'
      ]
    },
    {
      id: 'home-collection-rules',
      number: '10',
      title: 'Home Sample Collection: Important Points',
      paragraphs: [
        'Home sample collection is available for eligible investigations, subject to service availability, location, appointment timing and specimen requirements.'
      ],
      bullets: [
        'Not every laboratory test can be collected at home; certain specialised specimens require a centre visit.',
        'Some samples have strict timing, temperature, handling or stability requirements.',
        'The laboratory may reject a specimen that is insufficient, contaminated, improperly labelled or outside stability window.',
        'Ensure the patient is available at the scheduled slot and the collection specialist can access the location.'
      ]
    },
    {
      id: 'pricing-tat',
      number: '11',
      title: 'Appointment, Pricing and Report Turnaround Time',
      paragraphs: [
        'Before confirming your booking, Health Express or the diagnostic provider will help confirm:'
      ],
      bullets: [
        'The exact investigation, diagnostic centre, home vs. centre visit, and appointment slot',
        'Applicable preparation/fasting requirements, price and any additional charges',
        'Estimated report turnaround time and whether reports are delivered digitally or require collection'
      ],
      closing: [
        'Report turnaround times are estimates, not guaranteed deadlines. Cultures, genetic tests, histopathology and specialised assays may take longer. For imaging, confirm whether the booking covers the scan, radiologist report and images.'
      ]
    },
    {
      id: 'missed-prep',
      number: '12',
      title: 'What If You Have Not Followed the Preparation Instructions?',
      paragraphs: [
        'If you have eaten during a required fasting period, taken a medicine you were instructed to withhold, collected a specimen incorrectly, or missed a preparation step, inform the diagnostic centre before the test or scan begins.',
        'Do not hide or attempt to correct the issue yourself. The provider will decide whether to proceed, adjust timing, or reschedule.',
        'If you feel unwell, faint, develop an allergic reaction or experience any concerning symptoms during a procedure, inform the healthcare professional immediately.'
      ]
    },
    {
      id: 'understanding-reports',
      number: '13',
      title: 'Understanding Your Reports',
      bullets: [
        'A laboratory or radiology report is one part of a broader clinical assessment.',
        'A result outside the reference range does not automatically mean disease, and a normal result does not always rule out a condition.',
        'Your treating doctor is the appropriate person to interpret results and advise on follow-up or treatment.',
        'Health Express helps coordinate diagnostic services and report access; it does not replace a medical consultation or provide a diagnosis.'
      ]
    },
    {
      id: 'tat-details',
      number: '14',
      title: 'Turnaround Time (TAT) and Home Sample Collection',
      paragraphs: [
        'The turnaround times displayed on Health Express are indicative estimates provided for general guidance and planning purposes. They are not guaranteed reporting timelines or provider-confirmed service-level commitments. Unless otherwise specified by the testing laboratory, the turnaround time begins when an acceptable specimen is received at the laboratory.',
        'Certain investigations, particularly cultures, genetic and cytogenetic tests, flow-cytometry investigations, specialized immunology tests and tests processed by reference laboratories, may require additional processing time. Turnaround times stated in working days generally exclude Sundays and public holidays.'
      ]
    },
    {
      id: 'home-collection-tiers',
      number: '15',
      title: 'Home Sample Collection Availability Tiers',
      paragraphs: [
        "Home sample collection availability is subject to the patient's serviceable PIN code, appointment availability, specimen requirements, sample stability, transportation conditions and acceptance criteria of the testing laboratory."
      ],
      bullets: [
        'Home Collection – Yes: Generally available through a trained home phlebotomist, subject to serviceability and appointment availability.',
        'Home Collection – Possible: Home or self-collection may be feasible, or a specimen pickup may be arranged after confirming container and transport requirements.',
        'Home Collection – No: The specimen or procedure generally requires collection at a laboratory or healthcare facility.',
        'Provider-Dependent: Home collection feasibility cannot be determined from the test name alone and must be confirmed with the testing laboratory.'
      ]
    }
  ],
  checklist: [
    'I have selected the correct test or imaging procedure.',
    'I have a prescription or medical order, where required.',
    'I have confirmed whether fasting is necessary and for how long.',
    'I have disclosed my current medicines, vitamins and supplements.',
    'I have informed the provider about relevant medical conditions and allergies.',
    'I have disclosed pregnancy, possible pregnancy or breastfeeding, where applicable.',
    'I have checked the specimen collection requirements, if it is a laboratory test.',
    'I have disclosed implants or metal fragments, if I am undergoing an MRI.',
    'I have confirmed whether contrast will be used for my scan.',
    'I have shared previous reports or images, where relevant.',
    'I have confirmed whether home collection is available or a centre visit is required.',
    'I understand the estimated report turnaround time and applicable charges.'
  ],
  disclaimer: {
    intro: 'The information on this page is intended for general patient guidance and is not a substitute for test-specific instructions, medical advice or the diagnostic provider\'s protocol. Once you submit a booking request, our Health Manager will contact you to understand your requirements and confirm the details before finalising your appointment. This may include confirming:',
    bullets: [
      'Service and examination details: The exact test, scan, procedure or service prescribed, including the body area or organ involved.',
      'Body region and coverage: Whether the examination involves the right side, left side or both sides, and the specific area that needs to be covered.',
      'Imaging requirements: The views, scan type, imaging technique or specialised protocol required.',
      'Contrast and special procedures: Whether contrast material, Doppler assessment, vascular imaging or image-guided sampling is required.',
      'Laboratory test requirements: Specimen type (blood, urine, stool, etc.), fasting, timing restrictions and test-specific instructions.',
      'Clinical information: The reason for the investigation, relevant symptoms, diagnosis and doctor instructions.',
      'Patient preparation and safety: Fasting, full bladder, dietary restrictions, allergies, kidney function, pregnancy status or MRI implant compatibility.',
      'Service-specific requirements: Single vs. bilateral limbs, vascular territory, additional measurements or 3D/4D imaging.',
      'Availability and appointment arrangements: Service provider, location, home collection vs. centre visit and expected turnaround time.'
    ],
    closing: 'Always follow the instructions issued by your prescribing doctor and the provider performing the investigation. Do not stop prescribed medicines, begin fasting, change your diet or alter any treatment without appropriate medical instructions.'
  }
};
