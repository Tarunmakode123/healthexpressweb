import { ALL_SERVICES } from '../data/services.js';
import { HEALTH_ARTICLES } from '../data/articles.js';
import { CALCULATORS } from '../data/calculators.js';
import { POPULAR_SURGERIES_CATEGORIES } from '../data/surgeries.js';
import { LEGAL_POLICIES } from '../data/legalPolicies.js';

export const SITE_ORIGIN = 'https://healthexpress.care';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/logo.png`;
const DEFAULT_DESCRIPTION = 'Book diagnostics, health checkups, home healthcare and telemedicine with Health Express. Upload your prescription or tell us what you need — we take care of the rest.';

const INDEXABLE_ROUTE_METADATA = {
  '/': {
    title: 'Health Express | Healthcare, Diagnostics & Preventive Care',
    description: DEFAULT_DESCRIPTION
  },
  '/services': {
    title: 'Complete Care, All in One Place | Health Express',
    description: 'From tests to treatment, care begins here.'
  },
  '/home-nursing-care': {
    title: 'Home Nursing & Care at Home in Bengaluru | Health Express',
    description: 'Find and coordinate home nursing, elderly care, caregivers and Japa caregivers in Bengaluru. Tell Health Express what you need and we’ll help coordinate suitable care at home.'
  },
  '/surgeries': {
    title: 'Surgery & Treatment Options in India | Doctors, Hospitals & Costs | Health Express',
    description: 'Trusted care from consultation to recovery.',
    ogImage: `${SITE_ORIGIN}/images/services/surgeryicon.png`
  },
  '/health-library': {
    title: 'Health Blogs & Articles | Health Express',
    description: 'Clear answers for healthier living.',
    ogImage: `${SITE_ORIGIN}/images/services/recordimg.png`
  },
  '/health-calculators': {
    title: 'Health Calculators | Health Express',
    description: 'Simple tools for smarter health choices.',
    ogImage: `${SITE_ORIGIN}/images/services/testimggnew.webp`
  },
  '/about': {
    title: 'About Health Express | Our Story & Mission',
    description: 'Behind every diagnostic test, prescription, or home nursing visit is a person — and a family that cares deeply about them. We are building a simpler way to manage healthcare with total peace of mind.'
  },
  '/how-it-works': {
    title: 'How Health Express Works | Care, Collection & Reports',
    description: 'See how Health Express coordinates booking, doorstep sample collection, accredited lab processing, and digital reports, with a focus on trust and quality.'
  },
  '/providers': {
    title: 'Scale Your Healthcare Reach | Health Express',
    description: 'Join Bengaluru’s fastest-growing connected healthcare network. We connect verified diagnostic labs, imaging centers, home nursing agencies, pharmacies, and specialty clinics with patients seamlessly.'
  },
  '/contact': {
    title: 'Contact Health Express | Healthcare Support & Bookings',
    description: 'Have a question, prescription, or medical requirement? Reach Health Express staff directly via WhatsApp or message form.'
  },
  '/telemedicine': {
    title: 'Telemedicine & Doctor Consultations | Health Express',
    description: 'Speak to a doctor from home.',
    ogImage: `${SITE_ORIGIN}/images/services/drprofile.png`
  }
};

const NON_INDEXABLE_ROUTE_METADATA = {
  '/auth': {
    title: 'Sign In | Health Express',
    description: 'Sign in to your Health Express account.'
  },
  '/login': {
    title: 'Customer Login | Health Express',
    description: 'Log in to your Health Express customer account.'
  },
  '/signup': {
    title: 'Create an Account | Health Express',
    description: 'Create or access your Health Express customer account.'
  },
  '/account': {
    title: 'Account | Health Express',
    description: 'Access your Health Express customer account.'
  },
  '/dashboard': {
    title: 'Customer Dashboard | Health Express',
    description: 'Manage your Health Express customer account.'
  },
  '/admin': {
    title: 'Administration | Health Express',
    description: 'Health Express administration.'
  },
  '/admin/dispatch': {
    title: 'Dispatch Operations | Health Express',
    description: 'Health Express dispatch operations.'
  },
  '/track': {
    title: 'Track Your Order | Health Express',
    description: 'Check the status of your Health Express order.'
  },
  '/home-nursing': {
    title: 'Home Nursing & Care at Home in Bengaluru | Health Express',
    description: 'Find and coordinate home nursing, elderly care, caregivers and Japa caregivers in Bengaluru.'
  },
  '/genomics': {
    title: 'Genomics: Genetic & Epigenetic DNA Testing | HealthExpress.care',
    description: 'Decode your DNA and track how your lifestyle shapes your health. Explore clinical-grade genetic and epigenetic testing panels with doorstep sample collection and actionable reports.'
  }
};

const CANONICAL_REDIRECTS = {
  '/home-nursing': '/home-nursing-care',
  '/account': '/dashboard'
};

const SERVICES_BY_SLUG = new Map(ALL_SERVICES.map((service) => [service.slug, service]));
const ARTICLES_BY_SLUG = new Map(HEALTH_ARTICLES.map((article) => [article.slug, article]));
const CALCULATORS_BY_SLUG = new Map(CALCULATORS.map((calculator) => [calculator.slug, calculator]));
const SERVICE_NAME_COUNTS = new Map();
ALL_SERVICES.forEach(({ name }) => SERVICE_NAME_COUNTS.set(name, (SERVICE_NAME_COUNTS.get(name) || 0) + 1));
const SERVICE_SEO_LABEL_BY_SLUG = new Map();
const seenServiceLabels = new Map();
ALL_SERVICES.forEach((service) => {
  const baseName = service.name || titleFromSlug(service.slug);
  let label = baseName;
  if (SERVICE_NAME_COUNTS.get(baseName) > 1) {
    if (service.service_code) {
      label = `${baseName} (${service.service_code})`;
    } else {
      const occ = (seenServiceLabels.get(baseName) || 0) + 1;
      seenServiceLabels.set(baseName, occ);
      label = `${baseName} (${occ})`;
    }
  }
  SERVICE_SEO_LABEL_BY_SLUG.set(service.slug, label);
});
const SURGERIES_BY_SLUG = new Map(
  POPULAR_SURGERIES_CATEGORIES.flatMap((category) =>
    category.items.map((procedure) => [procedure.slug, { ...procedure, category: category.category }])
  )
);
const SURGERY_NAME_COUNTS = new Map();
SURGERIES_BY_SLUG.forEach(({ name }) => SURGERY_NAME_COUNTS.set(name, (SURGERY_NAME_COUNTS.get(name) || 0) + 1));

function normalizePath(pathname) {
  return pathname.replace(/\/+$/, '') || '/';
}

function titleFromSlug(slug) {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function createRouteMetadata(pathname, title, description, indexable = true, ogImage = DEFAULT_OG_IMAGE) {
  const canonicalPath = CANONICAL_REDIRECTS[pathname] || pathname;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath === '/' ? '/' : `${canonicalPath}/`}`;
  return {
    title: title.replace(/\s+/g, ' ').trim(),
    description: description.replace(/\s+/g, ' ').trim(),
    canonicalUrl,
    ogImage,
    robots: indexable ? 'index,follow' : 'noindex,nofollow',
    indexable
  };
}

export function getSeoMetadata(pathname) {
  const routePath = normalizePath(pathname);
  const knownRoute = INDEXABLE_ROUTE_METADATA[routePath];
  if (knownRoute) {
    return createRouteMetadata(routePath, knownRoute.title, knownRoute.description, true, knownRoute.ogImage);
  }

  const nonIndexableRoute = NON_INDEXABLE_ROUTE_METADATA[routePath];
  if (nonIndexableRoute) {
    return createRouteMetadata(routePath, nonIndexableRoute.title, nonIndexableRoute.description, false);
  }

  const routeMatch = routePath.match(/^\/(services|health-library|health-calculators|surgeries|legal)\/([^/]+)$/);
  if (routeMatch) {
    const [, routeType, slug] = routeMatch;
    if (routeType === 'services') {
      const service = SERVICES_BY_SLUG.get(slug);
      const title = service?.name || titleFromSlug(slug);
      const serviceLabel = (service && SERVICE_SEO_LABEL_BY_SLUG.get(service.slug)) || title;
      const description = service
        ? `${serviceLabel}. ${service.description || `View booking details for ${title} with Health Express.`}`
        : `View service information and booking details for ${title} with Health Express.`;
      return createRouteMetadata(routePath, `${serviceLabel} | Health Express`, description, Boolean(service));
    }

    if (routeType === 'health-library') {
      const article = ARTICLES_BY_SLUG.get(slug);
      const title = article?.title || titleFromSlug(slug);
      const description = article?.summary || `Read this Health Express patient guide about ${title}.`;
      return createRouteMetadata(routePath, `${title} | Health Express`, description, Boolean(article), article?.image || DEFAULT_OG_IMAGE);
    }

    if (routeType === 'health-calculators') {
      const calculator = CALCULATORS_BY_SLUG.get(slug);
      const title = calculator?.title || titleFromSlug(slug);
      const description = calculator?.shortDesc || `Use the Health Express ${title} and read its related health guidance.`;
      return createRouteMetadata(routePath, `${title} | Health Express`, description, Boolean(calculator));
    }

    if (routeType === 'surgeries') {
      const procedure = SURGERIES_BY_SLUG.get(slug);
      const title = procedure?.name || titleFromSlug(slug);
      const isDuplicateName = procedure && SURGERY_NAME_COUNTS.get(procedure.name) > 1;
      const procedureLabel = isDuplicateName ? `${procedure.category} ${title}` : title;
      const description = procedure?.description
        ? `${isDuplicateName ? `${procedure.category}: ` : ''}${procedure.description}`
        : `${isDuplicateName ? `${procedure.category}: ` : ''}Explore specialist and hospital options for ${title} with Health Express.`;
      return createRouteMetadata(
        routePath,
        `${procedureLabel} | Surgery Options in India | Health Express`,
        description,
        Boolean(procedure),
        `${SITE_ORIGIN}/images/services/surgeryicon.png`
      );
    }

    const policy = LEGAL_POLICIES[slug];
    const title = policy?.shortTitle || titleFromSlug(slug);
    const policyText = policy?.sections
      ?.flatMap((section) => section.content || [])
      .find((content) => typeof content === 'string' && content.trim());
    const description = policyText || title;
    return createRouteMetadata(
      routePath,
      `${title} | Health Express`,
      description,
      Boolean(policy)
    );
  }

  if (routePath.startsWith('/track/')) {
    return createRouteMetadata(
      routePath,
      'Track Your Order | Health Express',
      'Check the status of your Health Express order.',
      false
    );
  }

  if (routePath.startsWith('/admin/')) {
    return createRouteMetadata(routePath, 'Administration | Health Express', 'Health Express administration.', false);
  }

  if (routePath.startsWith('/phlebotomist')) {
    return createRouteMetadata(routePath, 'Phlebotomist Staff Portal | Health Express', 'Health Express phlebotomist field portal.', false);
  }

  if (routePath.startsWith('/join-phlebotomist')) {
    return createRouteMetadata(routePath, 'Join as Phlebotomist | Health Express', 'Apply to join the Health Express phlebotomist network.', false);
  }

  if (routePath.startsWith('/dashboard/')) {
    return createRouteMetadata(routePath, 'Customer Dashboard | Health Express', 'Manage your Health Express customer account.', false);
  }

  return createRouteMetadata(routePath, 'Page Not Found | Health Express', 'The requested Health Express page could not be found.', false);
}

const CATALOG_SEO_ROUTES = [
  ...ALL_SERVICES.map((service) => `/services/${service.slug}`),
  ...HEALTH_ARTICLES.map((article) => `/health-library/${article.slug}`),
  ...CALCULATORS.map((calculator) => `/health-calculators/${calculator.slug}`),
  ...Array.from(SURGERIES_BY_SLUG.keys()).map((slug) => `/surgeries/${slug}`),
  ...Object.keys(LEGAL_POLICIES).map((type) => `/legal/${type}`)
];

export const INDEXABLE_SEO_ROUTES = Array.from(new Set([
  ...Object.keys(INDEXABLE_ROUTE_METADATA),
  ...CATALOG_SEO_ROUTES.filter((routePath) => getSeoMetadata(routePath).indexable)
]));

export const PRERENDERED_SEO_ROUTES = Array.from(new Set([
  ...INDEXABLE_SEO_ROUTES,
  ...Object.keys(NON_INDEXABLE_ROUTE_METADATA),
  ...CATALOG_SEO_ROUTES,
  '/admin'
]));
