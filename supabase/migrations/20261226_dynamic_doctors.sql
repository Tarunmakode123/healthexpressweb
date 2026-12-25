-- ============================================================================
-- HealthExpress — Phase 2 CMS: Dynamic Telemedicine Doctors
-- Migration: 20261226_dynamic_doctors.sql
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  initials text NOT NULL DEFAULT 'DR',
  image text NULL,
  gradient text NOT NULL DEFAULT 'from-purple-100 via-violet-50 to-indigo-100',
  avatar_bg text NOT NULL DEFAULT 'bg-purple-700',
  designation text NOT NULL,
  degree text NOT NULL,
  starting_price numeric NOT NULL DEFAULT 499,
  modes text[] NOT NULL DEFAULT ARRAY['Video', 'Audio', 'Chat']::text[],
  availability text NOT NULL DEFAULT 'Appointment Required',
  verified boolean NOT NULL DEFAULT true,
  rating text NOT NULL DEFAULT '4.9',
  experience text NOT NULL DEFAULT '5+ Years',
  languages text[] NOT NULL DEFAULT ARRAY['English', 'Hindi']::text[],
  bio text NULL,
  conditions_treated text[] NOT NULL DEFAULT '{}'::text[],
  education text[] NOT NULL DEFAULT '{}'::text[],
  consultation_includes text[] NOT NULL DEFAULT '{}'::text[],
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb,
  display_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doctors_active_order ON public.doctors(is_active, display_order);

ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active doctors" ON public.doctors;
CREATE POLICY "Public can view active doctors"
  ON public.doctors
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Admin can manage doctors" ON public.doctors;
CREATE POLICY "Admin can manage doctors"
  ON public.doctors
  FOR ALL
  TO authenticated
  USING (public.check_is_admin() = true)
  WITH CHECK (public.check_is_admin() = true);

GRANT SELECT ON public.doctors TO anon, authenticated;
GRANT ALL ON public.doctors TO authenticated, service_role;

INSERT INTO public.doctors (
  slug, name, initials, image, gradient, avatar_bg, designation, degree,
  starting_price, modes, availability, verified, rating, experience,
  languages, bio, conditions_treated, education, consultation_includes,
  faqs, display_order, is_active
)
VALUES
  ('dr-ananya-sharma', 'Dr. Ananya Sharma', 'AS', '/images/doctors/dr-ananya-sharma.jpg', 'from-purple-100 via-violet-50 to-indigo-100', 'bg-purple-700', 'General Physician', 'MBBS, MD - General Medicine', 499, ARRAY['Video', 'Audio', 'Chat']::text[], 'Appointment Required', true, '4.9', '10+ Years', ARRAY['English', 'Hindi', 'Kannada']::text[], 'Dr. Ananya Sharma is a General Physician focused on comprehensive primary care, acute fever evaluation, preventive health screening, and long-term metabolic follow-up. She works closely with patients to review lab reports clearly and coordinate practical next steps.', ARRAY['Fever & Viral Infections', 'Diabetes & Blood Sugar Review', 'Hypertension & BP Management', 'Thyroid & Lipid Panel Follow-up', 'Respiratory & Seasonal Cough', 'Preventive Health Checkup Review']::text[], ARRAY['MBBS — Government Medical College (Sample Profile)', 'MD (General Medicine) — Postgraduate Medical Institute (Sample Profile)', 'Registered Medical Practitioner — Telemedicine Care Network']::text[], ARRAY['1-on-1 Video, Audio, or Chat consultation by appointment', 'Digital e-prescription saved to your Health Express record', 'Coordinated NABL lab test guidance & report review']::text[], '[{"question":"Can Dr. Ananya Sharma review my recent blood test reports?","answer":"Yes. You can upload your NABL lab reports or prior prescriptions before your appointment so the doctor can review them during the consultation."},{"question":"How will I receive my prescription after the call?","answer":"A digital e-prescription is shared with you after the consultation and coordinated through your Health Express Care Manager."}]'::jsonb, 1, true),
  ('dr-priya-deshmukh', 'Dr. Priya Deshmukh', 'PD', '/images/doctors/dr-priya-deshmukh.jpg', 'from-rose-100 via-pink-50 to-purple-100', 'bg-rose-600', 'Consultant Gynecologist', 'MBBS, MS - Gynaecology', 599, ARRAY['Video', 'Audio']::text[], 'Appointment Required', true, '4.9', '11+ Years', ARRAY['English', 'Hindi', 'Marathi']::text[], 'Dr. Priya Deshmukh specializes in women’s reproductive health, PCOS/PCOD management, menstrual health, and antenatal care guidance. She offers private, empathetic consultations tailored to every life stage.', ARRAY['PCOS / PCOD Management', 'Irregular Periods & Hormonal Health', 'Preconception & Fertility Guidance', 'Antenatal & Postnatal Advice', 'Pelvic Health & UTI Evaluation', 'Menopause Care']::text[], ARRAY['MBBS — Recognized Medical University (Sample Profile)', 'MS (Obstetrics & Gynaecology) — Teaching Hospital (Sample Profile)', 'Member — Women’s Health & Tele-Care Panel']::text[], ARRAY['Private 1-on-1 Video or Audio consultation by appointment', 'Digital e-prescription and hormone/ultrasound test guidance', 'Care Manager coordination for follow-up diagnostics']::text[], '[{"question":"Should I keep my ultrasound or hormone reports ready?","answer":"Yes, uploading prior pelvic ultrasound or hormone panels (AMH, FSH, LH, TSH) helps the specialist give more accurate guidance."},{"question":"Are consultations confidential?","answer":"All consultations are strictly private and conducted 1-on-1 with the specialist."}]'::jsonb, 2, true),
  ('dr-neha-verma', 'Dr. Neha Verma', 'NV', '/images/doctors/dr-neha-verma.jpg', 'from-amber-100 via-orange-50 to-yellow-100', 'bg-amber-600', 'Pediatrician', 'MBBS, MD - Pediatrics', 549, ARRAY['Video', 'Audio', 'Chat']::text[], 'Appointment Required', true, '4.9', '9+ Years', ARRAY['English', 'Hindi']::text[], 'Dr. Neha Verma provides compassionate pediatric care for infants, children, and adolescents—covering growth milestones, childhood infections, nutrition, and vaccination schedules.', ARRAY['Childhood Fever & Cold', 'Growth & Nutrition Guidance', 'Vaccination Schedule Counseling', 'Pediatric Allergies & Skin Rashes', 'Digestive & Stomach Issues', 'Vitamin & Immunity Screening']::text[], ARRAY['MBBS — Pediatric Teaching Medical College (Sample Profile)', 'MD (Pediatrics) — Children’s Referral Centre (Sample Profile)', 'Pediatric Tele-Consultation Specialist']::text[], ARRAY['Parent-friendly Video, Audio, or Chat consultation', 'Age-appropriate e-prescription & dosage instructions', 'Guidance on pediatric home sample collection if tests are needed']::text[], '[{"question":"Can parents consult for infants and toddlers?","answer":"Yes, Dr. Neha Verma consults with parents for newborns, toddlers, and school-age children. Emergency symptoms should always be seen at a hospital immediately."},{"question":"Can I share my child’s vaccination card?","answer":"Yes, you can upload your child’s vaccination record or growth chart using the Upload Prescription / Reports button."}]'::jsonb, 3, true),
  ('dr-pooja-iyer', 'Dr. Pooja Iyer', 'PI', '/images/doctors/dr-pooja-iyer.jpg', 'from-teal-100 via-emerald-50 to-cyan-100', 'bg-teal-700', 'Dermatologist', 'MBBS, MD - Dermatology', 599, ARRAY['Video', 'Chat']::text[], 'Appointment Required', true, '4.9', '8+ Years', ARRAY['English', 'Hindi', 'Tamil']::text[], 'Dr. Pooja Iyer treats clinical skin, hair, and nail conditions including acne, eczema, hair fall, and pigmentation, combining evidence-based dermatology with practical daily routines.', ARRAY['Acne & Post-Acne Marks', 'Hair Fall & Scalp Conditions', 'Eczema, Psoriasis & Rashes', 'Skin Allergies & Hives', 'Pigmentation & Sun Care', 'Nail & Fungal Infections']::text[], ARRAY['MBBS — Medical Sciences University (Sample Profile)', 'MD (Dermatology, Venereology & Leprology) (Sample Profile)', 'Clinical Dermatology Tele-Care Panel']::text[], ARRAY['HD Video or Chat consultation with visual skin/hair review', 'Structured skincare & medical e-prescription', 'Follow-up blood panel recommendations (Vitamin D, B12, Iron, Thyroid)']::text[], '[{"question":"Can I share photos of my skin or scalp before the video call?","answer":"Yes, clear daylight photos uploaded prior to your appointment help the dermatologist assess your concern effectively."}]'::jsonb, 4, true),
  ('dr-ritu-saxena', 'Dr. Ritu Saxena', 'RS', '/images/doctors/dr-ritu-saxena.jpg', 'from-red-100 via-rose-50 to-orange-100', 'bg-red-600', 'Cardiologist', 'MBBS, DM - Cardiology', 799, ARRAY['Video', 'Audio']::text[], 'Appointment Required', true, '4.9', '14+ Years', ARRAY['English', 'Hindi']::text[], 'Dr. Ritu Saxena is a Senior Cardiologist offering preventive heart evaluations, lipid & blood-pressure management, ECG/Echo report second opinions, and post-cardiac lifestyle guidance.', ARRAY['High Blood Pressure (Hypertension)', 'Cholesterol & Lipid Disorders', 'ECG, Echo & TMT Report Review', 'Preventive Cardiac Risk Assessment', 'Heart Surgery Second Opinion', 'Palpitations & Follow-up Care']::text[], ARRAY['MBBS & MD (Medicine) — Premier Medical Institute (Sample Profile)', 'DM (Cardiology) — Tertiary Heart Centre (Sample Profile)', 'Senior Non-Invasive & Preventive Cardiology Consultant']::text[], ARRAY['Specialist 1-on-1 Video or Audio review of ECG/Echo/Lipid reports', 'Personalized cardiac risk & medication review', 'Coordination with Health Express for cardiac diagnostic panels']::text[], '[{"question":"Is tele-cardiology suitable for chest pain emergencies?","answer":"No. If you are experiencing acute chest pain, breathlessness, or fainting, call 112/108 or visit the nearest emergency hospital immediately."}]'::jsonb, 5, true),
  ('dr-sneha-pillai', 'Dr. Sneha Pillai', 'SP', '/images/doctors/dr-sneha-pillai.jpg', 'from-indigo-100 via-blue-50 to-sky-100', 'bg-indigo-700', 'Endocrinologist', 'MBBS, DNB - Endocrinology', 699, ARRAY['Video', 'Audio']::text[], 'Appointment Required', true, '4.9', '10+ Years', ARRAY['English', 'Malayalam', 'Hindi']::text[], 'Dr. Sneha Pillai specializes in diabetes, thyroid disorders, hormonal imbalances, osteoporosis, and metabolic health, helping patients interpret HbA1c and endocrine lab trends.', ARRAY['Type 1 & Type 2 Diabetes', 'Hypothyroidism & Hyperthyroidism', 'HbA1c & Insulin Resistance', 'PCOS & Hormonal Disorders', 'Vitamin D & Calcium / Bone Health', 'Adrenal & Pituitary Evaluations']::text[], ARRAY['MBBS & MD (Internal Medicine) (Sample Profile)', 'DNB (Endocrinology) — Specialty Endocrine Centre (Sample Profile)', 'Metabolic & Diabetes Care Consultant']::text[], ARRAY['Detailed review of HbA1c, fasting glucose, and thyroid panels', 'Structured e-prescription & follow-up testing schedule', 'Home blood sample collection coordination via Health Express']::text[], '[{"question":"Which lab reports should I upload before an endocrinology consult?","answer":"Recent HbA1c, Fasting/PP Blood Sugar, TSH/Free T3/Free T4, and Lipid Profile reports are very helpful."}]'::jsonb, 6, true),
  ('dr-kavita-menon', 'Dr. Kavita Menon', 'KM', '/images/doctors/dr-kavita-menon.jpg', 'from-violet-100 via-purple-50 to-fuchsia-100', 'bg-violet-700', 'Neurologist', 'MBBS, DM - Neurology', 799, ARRAY['Video']::text[], 'Appointment Required', true, '4.9', '12+ Years', ARRAY['English', 'Malayalam', 'Kannada']::text[], 'Dr. Kavita Menon provides specialist neurology consultations for chronic headaches, migraines, neuropathy, vertigo, and MRI/CT brain & spine report second opinions.', ARRAY['Migraine & Chronic Headaches', 'Vertigo & Dizziness', 'Nerve Pain & Neuropathy', 'MRI Brain / Spine Report Review', 'Sleep & Memory Concerns', 'Seizure Follow-up Care']::text[], ARRAY['MBBS & MD (Medicine) (Sample Profile)', 'DM (Neurology) — Neurosciences Institute (Sample Profile)', 'Consultant Neurologist']::text[], ARRAY['1-on-1 Video consultation with MRI/CT report review', 'Digital e-prescription & specialist follow-up plan', 'Radiology scan & neuro-panel coordination if advised']::text[], '[{"question":"Can Dr. Kavita Menon review my MRI Brain or Spine report?","answer":"Yes. Upload your MRI/CT report ahead of the video consultation for a structured specialist review."}]'::jsonb, 7, true),
  ('dr-meenakshi-roy', 'Dr. Meenakshi Roy', 'MR', '/images/doctors/dr-meenakshi-roy.jpg', 'from-cyan-100 via-sky-50 to-teal-100', 'bg-cyan-700', 'Ophthalmologist', 'MBBS, MS - Ophthalmology', 599, ARRAY['Video', 'Audio']::text[], 'Appointment Required', true, '4.9', '9+ Years', ARRAY['English', 'Hindi', 'Bengali']::text[], 'Dr. Meenakshi Roy offers online eye consultations for dry eyes, digital eye strain, eye allergies, cataract surgery guidance, and LASIK pre-evaluation counseling.', ARRAY['Digital Eye Strain & Dry Eyes', 'Redness & Eye Allergies', 'Cataract Surgery Counseling', 'LASIK & Refractive Guidance', 'Diabetic Eye Screening Advice', 'Prescription & Follow-up Review']::text[], ARRAY['MBBS — Medical University (Sample Profile)', 'MS (Ophthalmology) — Eye Care Institute (Sample Profile)', 'Ophthalmic Tele-Consultation Specialist']::text[], ARRAY['1-on-1 Video or Audio eye consultation', 'Digital e-prescription for drops/care', 'Pre-surgical guidance for Cataract or LASIK evaluation']::text[], '[{"question":"Can I consult for Cataract or LASIK surgery planning?","answer":"Yes, Dr. Meenakshi Roy can guide you on pre-operative tests, lens options, and next steps for in-clinic evaluation."}]'::jsonb, 8, true)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
