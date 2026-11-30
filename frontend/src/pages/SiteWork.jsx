import { Callout } from '../components/ui.jsx';

export default function SiteWork() {
  return (
    <>
      <h2>Site work</h2>
      <Callout>
        Not connected yet. This tab will show work progress and daily reports, tasks and who they are assigned to,
        material inventory per site, and labour and site expenses, read from Powerplay. Zoho Books does not track stock,
        so inventory will come from Powerplay once its API or export route is confirmed.
      </Callout>
    </>
  );
}
