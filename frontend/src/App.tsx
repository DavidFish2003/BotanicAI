import { useEffect } from 'react';
import { Sprout } from 'lucide-react';
import { SearchPage } from './pages/SearchPage';
import { MethodPage } from './pages/MethodPage';
import { OnboardingTour } from './components/OnboardingTour';
import { SiteFooter } from './components/Landing';
import { Link, useRoute, useScrollOnRouteChange } from './router';

const TITLES = {
  '/': 'BotanicAI — The Search Engine For Plant Biochemistry',
  '/method': 'Method — BotanicAI',
} as const;

function App() {
  const route = useRoute();
  useScrollOnRouteChange(route);

  useEffect(() => {
    document.title = TITLES[route];
  }, [route]);

  return (
    <div className="page">
      <header className="site-header">
        <Link className="wordmark" to="/">
          <Sprout size={22} aria-hidden="true" />
          BotanicAI
        </Link>
        <nav className="site-nav" aria-label="Site">
          <Link to="/method" aria-current={route === '/method' ? 'page' : undefined}>
            Method
          </Link>
          <Link to="/#faq">Questions</Link>
          {route === '/' && <OnboardingTour />}
        </nav>
      </header>

      {/* Kept mounted while another page is open, so search results survive navigation */}
      <div hidden={route !== '/'}>
        <SearchPage />
      </div>
      {route === '/method' && <MethodPage />}

      <SiteFooter />
    </div>
  );
}

export default App;
