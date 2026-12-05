import { useEffect, useState } from 'react';
import { repo, useHoldings } from './data/store';
import { useMarketRefresh } from './data/useMarket';
import { AddHolding } from './ui/AddHolding';
import { EditHolding } from './ui/EditHolding';
import { HoldingsScreen } from './ui/HoldingsScreen';
import { Logo } from './ui/Logo';
import { SettingsScreen } from './ui/SettingsScreen';
import { TankScreen } from './ui/TankScreen';
import { PixelButton } from './ui/pixel/PixelButton';
import { PixelCheck } from './ui/pixel/PixelCheck';
import { PixelRoot } from './ui/pixel/PixelRoot';
import { PixelScroll } from './ui/pixel/blocks';
import { PixelText } from './ui/pixel/PixelText';

type TabView = { name: 'tank' | 'holdings' | 'settings' };

type View =
  | TabView
  | { name: 'add' }
  | { name: 'edit'; id: string; focus: 'details' | 'colours'; returnTo: TabView['name'] };

const TABS = [
  { name: 'tank', label: 'Tank', icon: 'tank' },
  { name: 'holdings', label: 'Holdings', icon: 'holdings' },
  { name: 'settings', label: 'Settings', icon: 'settings' },
] as const;

export function App() {
  const [view, setView] = useState<View>({ name: 'tank' });
  const holdings = useHoldings();
  // Keeps prices fresh whichever screen is showing.
  const market = useMarketRefresh();

  useEffect(() => {
    void repo.ensureDefaultPen();
  }, []);

  const activeTab =
    view.name === 'add' ? 'holdings' : view.name === 'edit' ? view.returnTo : view.name;
  const toHoldings = () => setView({ name: 'holdings' });
  const backFromEdit = () => setView({ name: view.name === 'edit' ? view.returnTo : 'holdings' });
  const editing = view.name === 'edit' ? holdings?.find((h) => h.id === view.id) : undefined;

  return (
    <>
      <PixelRoot className="app">
        <header className="topbar">
          <h1 className="title">
            {/* The logo and name lead home, to the tank. */}
            <button
              type="button"
              className="title-home"
              aria-label="Bullish Sharks: go to the tank"
              onClick={() => setView({ name: 'tank' })}
            >
              <Logo />
              <PixelText text="Bullish Sharks" />
            </button>
          </h1>
          <nav aria-label="Main" className="px-row">
            {TABS.map((t) => (
              <PixelButton
                key={t.name}
                label={t.label}
                icon={t.icon}
                active={activeTab === t.name}
                aria-current={activeTab === t.name ? 'page' : undefined}
                onClick={() => setView({ name: t.name })}
              />
            ))}
          </nav>
        </header>
        <main className="main">
          {/*
            The tank stays mounted (hidden and paused) on other tabs, so fish
            keep their places and the WebGL tank isn't rebuilt on every visit.
          */}
          <div className="tank-page" hidden={view.name !== 'tank'}>
            <TankScreen
              active={view.name === 'tank'}
              market={market}
              onAdd={() => setView({ name: 'add' })}
              onChangeColours={(id) =>
                setView({ name: 'edit', id, focus: 'colours', returnTo: 'tank' })
              }
              onSettings={() => setView({ name: 'settings' })}
            />
          </div>
          {view.name !== 'tank' && (
            <PixelScroll>
              <div className="px-page">
                {view.name === 'holdings' && (
                  <HoldingsScreen
                    onAdd={() => setView({ name: 'add' })}
                    onEdit={(id) =>
                      setView({ name: 'edit', id, focus: 'details', returnTo: 'holdings' })
                    }
                    onColours={(id) =>
                      setView({ name: 'edit', id, focus: 'colours', returnTo: 'holdings' })
                    }
                  />
                )}
                {view.name === 'add' && <AddHolding onDone={toHoldings} />}
                {view.name === 'edit' && editing && (
                  <EditHolding
                    key={editing.id}
                    holding={editing}
                    focus={view.focus}
                    onDone={backFromEdit}
                  />
                )}
                {view.name === 'settings' && <SettingsScreen />}
              </div>
            </PixelScroll>
          )}
        </main>
      </PixelRoot>
      {new URLSearchParams(window.location.search).has('pixels') && <PixelCheck />}
    </>
  );
}
