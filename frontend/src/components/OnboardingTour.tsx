import React, { useEffect, useCallback } from 'react';
import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

const LOCAL_STORAGE_KEY = 'botanicai_tour_completed';

const exists = (selector: string) => document.querySelector(selector) !== null;

export const OnboardingTour: React.FC = () => {
  const startTour = useCallback(() => {
    const steps: DriveStep[] = [
      {
        element: '#tour-search-input',
        popover: {
          title: 'Search by plant name',
          description:
            'Type a scientific name such as Curcuma longa, or a common or local name such as turmeric, and pick the plant from the suggestions. A genus on its own also works, with broader results.',
          side: 'bottom',
          align: 'start',
        },
      },
    ];

    if (exists('#tour-evidence-map')) {
      steps.push({
        element: '#tour-evidence-map',
        popover: {
          title: 'Read the evidence map',
          description:
            'Rows are plant parts, columns are activities. Bigger dots mean more papers; empty cells are gaps in the papers mapped.',
          side: 'top',
          align: 'start',
        },
      });
    } else if (exists('#tour-how-it-works')) {
      steps.push({
        element: '#tour-how-it-works',
        popover: {
          title: 'Six databases, one map',
          description:
            'Each search queries PubMed, OpenAlex, Europe PMC, Semantic Scholar, Crossref and bioRxiv, then groups the findings by plant part.',
          side: 'top',
          align: 'start',
        },
      });
    }

    steps.push({
      element: '#tour-method',
      popover: {
        title: 'Know the limits',
        description:
          'Results come from automated reading of abstracts. Check the method notes, and read the linked papers before relying on a finding.',
        side: 'top',
        align: 'start',
      },
    });

    const driverObj = driver({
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
        localStorage.setItem(LOCAL_STORAGE_KEY, 'true');
      },
    });

    driverObj.drive();
  }, []);

  // Show once to first-time visitors
  useEffect(() => {
    if (localStorage.getItem(LOCAL_STORAGE_KEY)) return;
    const timer = setTimeout(startTour, 700);
    return () => clearTimeout(timer);
  }, [startTour]);

  return (
    <button id="tour-trigger-btn" type="button" onClick={startTour} className="btn btn-quiet">
      Guided tour
    </button>
  );
};
