import { type FormEvent, useState } from 'react';
import { type Backup, exportBackup, restoreBackup, validateBackup } from '../data/backup';
import {
  type ProviderId,
  REGROUP_SPEEDS,
  type RegroupSpeed,
  type Settings,
  type UpColour,
} from '../data/model';
import {
  PROVIDERS,
  type KeyTestResult,
  TILLA_TERMS_URL,
  describeProviderError,
  providerFromSettings,
  requestTillaKey,
  testProvider,
} from '../data/providers';
import { normalizeCurrency } from '../data/currency';
import { db, repo, useSettings } from '../data/store';
import { useHomeCurrency, useMarketEntries, useRefreshPlan } from '../data/useMarket';
import { downloadText } from './files';
import { ChangeTicker } from './ChangeTicker';
import { formatChangeRatio, formatInterval } from './format';
import { promptInstall, useInstallState } from './install';
import { PixelButton } from './pixel/PixelButton';
import { PixelInput } from './pixel/PixelInput';
import {
  PixelChoice,
  PixelField,
  PixelFileButton,
  PixelHeading,
  PixelLink,
  PixelParagraph,
} from './pixel/blocks';

export function SettingsScreen() {
  const settings = useSettings();
  if (!settings) return null;
  return (
    <section className="px-stack px-page-stack" aria-labelledby="settings-title">
      <PixelHeading text="Settings" id="settings-title" />
      <MarketDataSettings settings={settings} />
      <CurrencySettings settings={settings} />
      <ChangeColourSettings settings={settings} />
      <RegroupSettings settings={settings} />
      <TankModeSettings settings={settings} />
      <BackupSettings />
      <InstallSettings />
      <div className="px-panel px-stack px-wide">
        <PixelHeading text="About" level={3} />
        <PixelParagraph text="Not investment advice." tone="warning" />
        <PixelParagraph text="Bullish Sharks only shows prices, for fun. It never trades and never says what to buy or sell." />
        <PixelParagraph
          text="Your sharks and key are saved only in this browser. The feedback button is run by Flooper: notes you send go to them, with your browser details and the text of anything you point at. Clearing site data empties the tank, so export a backup now and then."
          tone="textMuted"
        />
      </div>
    </section>
  );
}

function MarketDataSettings({ settings }: { settings: Settings }) {
  const [provider, setProvider] = useState<ProviderId>(settings.provider);
  const [keys, setKeys] = useState(settings.apiKeys);
  const [showKey, setShowKey] = useState(false);
  const [test, setTest] = useState<KeyTestResult | 'running'>();
  const [saved, setSaved] = useState(false);

  const draft: Settings = {
    provider,
    apiKeys: Object.fromEntries(
      Object.entries(keys).flatMap(([id, k]) => (k?.trim() ? [[id, k.trim()]] : [])),
    ),
  };
  const info = PROVIDERS.find((p) => p.id === provider);
  const needsKey = info?.needsKey ?? false;
  const keyLabel = `${info?.name ?? ''} API key`;
  const plan = useRefreshPlan();

  async function save(e: FormEvent) {
    e.preventDefault();
    await repo.saveSettings(draft);
    setSaved(true);
  }

  /** A free TILLA key, filled in (saved with Save). Agrees to TILLA's terms, linked beside it. */
  async function getTillaKey() {
    setTest('running');
    try {
      const key = await requestTillaKey();
      setKeys({ ...keys, tilla: key });
      setSaved(false);
      setTest({ ok: true, detail: 'Got a free key. Save to use it.' });
    } catch (e) {
      setTest({ ok: false, detail: describeProviderError(e) });
    }
  }

  async function runTest() {
    const p = providerFromSettings(draft);
    if (!p) return setTest({ ok: false, detail: 'Enter a key first.' });
    setTest('running');
    setTest(await testProvider(p));
  }

  return (
    <form className="px-panel px-stack px-wide" onSubmit={(e) => void save(e)}>
      <PixelHeading text="Market data" level={3} />
      <PixelField label="Source">
        <PixelChoice
          label="Source"
          options={PROVIDERS.map((p) => ({ value: p.id, label: p.name }))}
          value={provider}
          onChange={(id) => {
            setProvider(id);
            setSaved(false);
            setTest(undefined);
          }}
        />
      </PixelField>
      {needsKey && (
        <>
          <PixelField label={keyLabel}>
            <div className="px-input-row">
              <PixelInput
                label={keyLabel}
                type={showKey ? 'text' : 'password'}
                value={keys[provider] ?? ''}
                onChange={(v) => {
                  setKeys({ ...keys, [provider]: v });
                  setSaved(false);
                  setTest(undefined);
                }}
              />
              <PixelButton
                label={showKey ? 'Hide' : 'Show'}
                aria-pressed={showKey}
                onClick={() => setShowKey(!showKey)}
              />
            </div>
          </PixelField>
          {provider === 'tilla' ? (
            <div className="px-row">
              <PixelButton
                label="Get a free key"
                aria-label="Get a free key (agrees to TILLA's terms)"
                disabled={test === 'running'}
                onClick={() => void getTillaKey()}
              />
              <PixelLink href={TILLA_TERMS_URL} text="TILLA terms" />
            </div>
          ) : (
            info?.keyUrl && (
              <div className="px-row">
                <PixelLink href={info.keyUrl} text="Get a free key" />
              </div>
            )
          )}
          <PixelParagraph
            text={`It stays in this browser and goes only to ${info?.name ?? 'the provider'}. ${info?.plan ?? ''}`}
            tone="textMuted"
          />
          {plan && plan.roundTheClockCount > 0 && (
            <PixelParagraph
              text={`Crypto and currencies never close, so they update every ${formatInterval(plan.roundTheClock)} to stay within that.`}
              tone="textMuted"
            />
          )}
          {plan?.overBudget && (
            <PixelParagraph
              text="Your holdings need more requests than the free plan allows, so some prices will update late."
              tone="warning"
            />
          )}
        </>
      )}
      <div className="px-row">
        <PixelButton type="submit" label="Save" icon="check" primary />
        <PixelButton
          label={test === 'running' ? 'Testing…' : needsKey ? 'Test key' : 'Test'}
          disabled={test === 'running'}
          onClick={() => void runTest()}
        />
      </div>
      <div role="status" className="px-stack">
        {saved && <PixelParagraph text="Saved." tone="success" />}
        {test && test !== 'running' && (
          <PixelParagraph text={test.detail} tone={test.ok ? 'success' : 'warning'} />
        )}
      </div>
    </form>
  );
}

/** "1 shark", "3 sharks". */
const sharks = (n: number) => `${n} ${n === 1 ? 'shark' : 'sharks'}`;

const COMMON_CURRENCIES = ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'JPY'];
const AUTO = 'auto';

/** The currency totals are shown in. Fish keep their own stock's currency. */
function CurrencySettings({ settings }: { settings: Settings }) {
  const home = useHomeCurrency();
  const entries = useMarketEntries();
  const held = [...(entries?.values() ?? [])].flatMap((e) =>
    e.quote?.currency ? [normalizeCurrency(e.quote.currency).code] : [],
  );
  const codes = [...new Set([...COMMON_CURRENCIES, ...held])];
  const value = settings.homeCurrency ?? AUTO;
  return (
    <div className="px-panel px-stack px-wide">
      <PixelHeading text="Currency" level={3} />
      <PixelParagraph
        text="Totals (weather, groups, territory) are shown in one currency. Each shark keeps its own."
        tone="textMuted"
      />
      <PixelChoice
        label="Home currency"
        options={[
          { value: AUTO, label: settings.homeCurrency ? 'Automatic' : `Automatic (${home})` },
          ...codes.map((c) => ({ value: c, label: c })),
        ]}
        value={value}
        onChange={(v) => void repo.saveSettings({ homeCurrency: v === AUTO ? undefined : v })}
      />
      <PixelParagraph
        text="Automatic uses the currency most of your holdings are in. Rates update twice a day."
        tone="textMuted"
      />
    </div>
  );
}

/** How today's change is coloured in fish and group details. */
function ChangeColourSettings({ settings }: { settings: Settings }) {
  return (
    <div className="px-panel px-stack px-wide">
      <PixelHeading text="Price colours" level={3} />
      <PixelParagraph
        text="Today's change is shown on a dark strip with an arrow, coloured like a price board."
        tone="textMuted"
      />
      <PixelChoice
        label="Rising prices are"
        options={[
          {
            value: 'green',
            label: 'Green up, red down',
            content: <PriceSample upColour="green" />,
          },
          { value: 'red', label: 'Red up, green down', content: <PriceSample upColour="red" /> },
        ]}
        value={settings.upColour ?? 'green'}
        onChange={(v) => void repo.saveSettings({ upColour: v === 'red' ? 'red' : undefined })}
      />
    </div>
  );
}

/** A rise and a fall as a price strip shows them, in one choice of colours. */
function PriceSample({ upColour }: { upColour: UpColour }) {
  return (
    <>
      <ChangeTicker change={1} text={formatChangeRatio(0.012)} upColour={upColour} />
      <ChangeTicker change={-1} text={formatChangeRatio(-0.008)} upColour={upColour} />
    </>
  );
}

/**
 * Pet mode or price board mode (src/care/wake.ts): wake and feed the sharks,
 * or just see the prices.
 */
function TankModeSettings({ settings }: { settings: Settings }) {
  const pet = settings.wakeUp !== false;
  return (
    <div className="px-panel px-stack px-wide">
      <PixelHeading text="Tank mode" level={3} />
      <PixelChoice
        label="Tank mode"
        options={[
          { value: 'pet', label: 'Pet mode' },
          { value: 'board', label: 'Price board' },
        ]}
        value={pet ? 'pet' : 'board'}
        onChange={(v) => void repo.saveSettings({ wakeUp: v === 'board' ? false : undefined })}
      />
      <PixelParagraph
        text={
          pet
            ? 'Your sharks start each day asleep. Tap one to wake it, or wake them all at once, then feed them. Feeding grows their bond.'
            : 'No waking and no reminders: every shark with a fresh price is awake, and sleeps only while its market is closed. You can still feed a shark from its details.'
        }
        tone="textMuted"
      />
      <PixelParagraph
        text="Either way, prices are never hidden: a shark's details show them asleep or awake."
        tone="textMuted"
      />
    </div>
  );
}

/** How fast fish move to their new places when the grouping or order changes. */
function RegroupSettings({ settings }: { settings: Settings }) {
  return (
    <div className="px-panel px-stack px-wide">
      <PixelHeading text="Rearranging" level={3} />
      <PixelParagraph
        text="How fast sharks swim to their new places when you change the group, sort or pens. Their everyday swimming stays the same."
        tone="textMuted"
      />
      <PixelChoice
        label="Rearranging speed"
        options={REGROUP_SPEEDS.map((v) => ({ value: v, label: REGROUP_LABEL[v] }))}
        value={settings.regroupSpeed ?? 'normal'}
        onChange={(v) => void repo.saveSettings({ regroupSpeed: v === 'normal' ? undefined : v })}
      />
    </div>
  );
}

const REGROUP_LABEL: Record<RegroupSpeed, string> = {
  slow: 'Slow',
  normal: 'Normal',
  fast: 'Fast',
  instant: 'Instant',
};

/** Add Bullish Sharks to the home screen or desktop, as an app that also opens offline. */
function InstallSettings() {
  const state = useInstallState();
  return (
    <div className="px-panel px-stack px-wide">
      <PixelHeading text="App" level={3} />
      {state === 'installed' ? (
        <PixelParagraph
          text="Installed. Bullish Sharks opens like an app, even offline."
          tone="success"
        />
      ) : (
        <>
          <PixelParagraph
            text="Install Bullish Sharks to open it like an app. It works offline, showing the last prices it saw."
            tone="textMuted"
          />
          {state === 'available' && (
            <div className="px-row">
              <PixelButton
                label="Install app"
                icon="import"
                primary
                onClick={() => void promptInstall()}
              />
            </div>
          )}
          {state === 'ios' && (
            <PixelParagraph text="On iPhone or iPad: tap Share, then Add to Home Screen." />
          )}
          {state === 'menu' && (
            <PixelParagraph text="Use your browser's menu: Install, or Add to Home screen." />
          )}
        </>
      )}
    </div>
  );
}

function BackupSettings() {
  const [pending, setPending] = useState<Backup>();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  async function exportJson() {
    const backup = await exportBackup(db);
    const date = backup.exportedAt.slice(0, 10);
    downloadText(
      `bullish-sharks-${date}.json`,
      JSON.stringify(backup, null, 2),
      'application/json',
    );
  }

  async function readFile(file: File) {
    setPending(undefined);
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return setMessage({ ok: false, text: "That file isn't a backup (not valid JSON)." });
    }
    const result = validateBackup(data);
    if (!result.ok) return setMessage({ ok: false, text: result.errors.join(' ') });
    setMessage(undefined);
    setPending(result.backup);
  }

  async function restore() {
    if (!pending) return;
    await restoreBackup(db, pending);
    setMessage({
      ok: true,
      text: `Restored ${sharks(pending.holdings.length)} in ${pending.pens.length} pens.`,
    });
    setPending(undefined);
  }

  return (
    <div className="px-panel px-stack px-wide">
      <PixelHeading text="Backup" level={3} />
      <PixelParagraph
        text="A file with your pens, sharks and colours. Your API key isn't in it."
        tone="textMuted"
      />
      <div className="px-row">
        <PixelButton label="Export backup" icon="export" onClick={() => void exportJson()} />
        <PixelFileButton
          label="Import backup…"
          icon="import"
          accept=".json,application/json"
          onFile={(f) => void readFile(f)}
        />
      </div>
      {pending && (
        <div className="px-stack" role="alertdialog" aria-label="Confirm restore">
          <PixelParagraph
            text={`Replace your whole tank with this backup (${sharks(pending.holdings.length)} in ${pending.pens.length} pens)? Your current sharks will be lost.`}
            tone="warning"
          />
          <div className="px-row">
            <PixelButton label="Replace my tank" onClick={() => void restore()} />
            <PixelButton label="Cancel" icon="close" onClick={() => setPending(undefined)} />
          </div>
        </div>
      )}
      <div role="status">
        {message && (
          <PixelParagraph text={message.text} tone={message.ok ? 'success' : 'warning'} />
        )}
      </div>
    </div>
  );
}
