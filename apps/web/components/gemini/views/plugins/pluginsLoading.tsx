import { Skeleton } from "@repo/ui/skeleton";
import { PLUGINS_LOADING_STYLES } from "@/css/views.styles";

const SKELETON_SECTIONS = [0, 1] as const;
const SKELETON_ROWS = [0, 1, 2, 3, 4, 5] as const;

export function PluginsDirectorySkeleton() {
  return (
    <div className={PLUGINS_LOADING_STYLES.dirRoot}>
      {SKELETON_SECTIONS.map((section) => (
        <div key={section} className={PLUGINS_LOADING_STYLES.dirSection}>
          <Skeleton className={PLUGINS_LOADING_STYLES.dirHeading} />
          <div className={PLUGINS_LOADING_STYLES.dirGrid}>
            {SKELETON_ROWS.map((row) => (
              <div key={row} className={PLUGINS_LOADING_STYLES.dirRow}>
                <Skeleton className={PLUGINS_LOADING_STYLES.dirTile} />
                <div className={PLUGINS_LOADING_STYLES.dirTextWrap}>
                  <Skeleton className={PLUGINS_LOADING_STYLES.dirTitle} />
                  <Skeleton className={PLUGINS_LOADING_STYLES.dirSubtitle} />
                </div>
                <Skeleton className={PLUGINS_LOADING_STYLES.dirAction} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function PluginDetailSkeleton() {
  return (
    <div className={PLUGINS_LOADING_STYLES.detailRoot}>
      <div className={PLUGINS_LOADING_STYLES.detailHeader}>
        <div className={PLUGINS_LOADING_STYLES.detailLead}>
          <Skeleton className={PLUGINS_LOADING_STYLES.detailTile} />
          <div className={PLUGINS_LOADING_STYLES.detailTextWrap}>
            <Skeleton className={PLUGINS_LOADING_STYLES.detailTitle} />
            <Skeleton className={PLUGINS_LOADING_STYLES.detailSubtitle} />
          </div>
        </div>
        <Skeleton className={PLUGINS_LOADING_STYLES.detailBtn} />
      </div>
      <Skeleton className={PLUGINS_LOADING_STYLES.detailHero} />
    </div>
  );
}

export function PluginSetupSkeleton() {
  return (
    <div className={PLUGINS_LOADING_STYLES.setupRoot}>
      <Skeleton className={PLUGINS_LOADING_STYLES.setupTitle} />
      <Skeleton className={PLUGINS_LOADING_STYLES.setupField} />
      <Skeleton className={PLUGINS_LOADING_STYLES.setupField} />
      <Skeleton className={PLUGINS_LOADING_STYLES.setupBtn} />
    </div>
  );
}

export function PluginDialogLoading() {
  return (
    <p className={PLUGINS_LOADING_STYLES.dialogStatus}>
      Opening dialog…
    </p>
  );
}
