import React, { useEffect, useCallback } from 'react';
import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

const RESULTS_TOUR_KEY = 'botanicai_results_tour_completed';
const ONBOARDING_KEY = 'botanicai_tour_completed';

interface SearchResultsTourProps {
  hasResults: boolean;
}

const CANDIDATE_STEPS: DriveStep[] = [
  {
    element: '#tour-evidence-map',
    popover: {
      title: 'Evidence map',
      description:
        'Each dot counts the mapped papers reporting an activity for a plant part. Empty cells show where nothing was reported.',
      side: 'top',
      align: 'start',
    },
  },
  {
    element: '#tour-morphology-filter',
    popover: {
      title: 'Narrow the results',
      description: 'Filter the plant parts below by part, by activity, or by how completely they were extracted.',
      side: 'top',
      align: 'start',
    },
  },
  {
    element: '#tour-results-phytochemistry',
    popover: {
      title: 'Compounds',
      description: 'Compounds named in the abstracts for this part. The best-known ones are matched to PubChem.',
      side: 'top',
      align: 'start',
    },
  },
  {
    element: '#tour-confidence-gauge',
    popover: {
      title: 'Extraction confidence',
      description:
        'How completely part, compounds and activities could be extracted. It does not rate the strength of the evidence; the papers do.',
      side: 'top',
      align: 'start',
    },
  },
  {
    element: '#tour-view-papers',
    popover: {
      title: 'Read the papers',
      description: 'Open the papers behind this part, read their abstracts, and download them as a PDF.',
      side: 'top',
      align: 'end',
    },
  },
];

export const SearchResultsTour: React.FC<SearchResultsTourProps> = ({ hasResults }) => {
  const startResultsTour = useCallback(() => {
    const steps = CANDIDATE_STEPS.filter((s) => typeof s.element === 'string' && document.querySelector(s.element));
    if (steps.length === 0) return;

    driver({
      showProgress: true,
      animate: true,
      smoothScroll: true,
      stagePadding: 8,
      stageRadius: 4,
      popoverClass: 'botanicai-tour-popover',
      nextBtnText: 'Next',
      prevBtnText: 'Back',
      doneBtnText: 'Done',
      steps,
      onDestroyed: () => {
        localStorage.setItem(RESULTS_TOUR_KEY, 'true');
      },
    }).drive();
  }, []);

  // First results only, and never on top of the onboarding tour.
  useEffect(() => {
    if (!hasResults) return;
    if (localStorage.getItem(RESULTS_TOUR_KEY)) return;
    if (!localStorage.getItem(ONBOARDING_KEY)) return;
    const timer = setTimeout(startResultsTour, 600);
    return () => clearTimeout(timer);
  }, [hasResults, startResultsTour]);

  return null;
};
