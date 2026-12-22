import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import PageHeader from "../components/ui/PageHeader";
import KpiCard from "../components/ui/KpiCard";
import Badge from "../components/ui/Badge";
import SexeBadge from "../components/ui/SexeBadge";
import Modal from "../components/ui/Modal";
import TablePagination from "../components/ui/TablePagination";
import { usePagination } from "../hooks/usePagination";
import { REGIONS_MADAGASCAR } from "../constants/regions-madagascar";
import { normaliserSexe } from "../utils/normaliserSexe";
import { deleteImportedMenages } from "../services/imports.api";
import MenageEditModal from "../components/menages/MenageEditModal";
import { formaterTelephoneMadagascar } from "../utils/telephoneMadagascar";
import { useAuthStore } from "../store/auth.store";
import { ListeSuivis, ResumeSuivi } from "../components/suivi/SuiviUsage";
import {
  OPTIONS_FILTRE_SUIVI,
  correspondFiltreSuivi,
  type FiltreSuivi,
} from "../components/suivi/suiviUsage.utils";
import {
  deleteMenage,
  fetchTousMenages,
  exportMenagesExcel,
  type CanalMenage,
  type CompteursSuiviMenages,
  type MenageItem,
} from "../services/menages.api";

export default function MenagesSection() {
  const role = useAuthStore((state) => state.role)?.toUpperCase();
  const isEntreprise = role === "RESPONSABLE_ENTREPRISE";
  const isMinistere = role === "MINISTERE";
  // Entreprise et ministère : liste en lecture seule, limitée à leur périmètre
  // (ménages rattachés à leurs produits / projets d'après l'historique).
  const isLectureSeule = isEntreprise || isMinistere;
  // Modification / suppression ligne par ligne : superadmin uniquement.
  const isSuperAdmin = role === "SUPERADMIN";
  const [searchParams, setSearchParams] = useSearchParams();
  const lotFilter = searchParams.get("lot");
  const [menages, setMenages] = useState<MenageItem[]>([]);
  const [compteurs, setCompteurs] = useState({
    total: 0,
    vente: 0,
    distribution: 0,
    non_defini: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [purging, setPurging] = useState(false);
  // `?q=` : recherche pré-remplie (lien « Corriger » depuis les anomalies).
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [menageEdite, setMenageEdite] = useState<MenageItem | null>(null);
  const [menageASupprimer, setMenageASupprimer] = useState<MenageItem | null>(null);
  const [suppressionEnCours, setSuppressionEnCours] = useState(false);
  const [exportEnCours, setExportEnCours] = useState(false);
  const [regionFilter, setRegionFilter] = useState("");
  const [canalFilter, setCanalFilter] = useState<Exclude<CanalMenage, "non-définis"> | "">("");
  const [sexeFilter, setSexeFilter] = useState<"" | "FEMME" | "HOMME" | "INCONNU">("");
  // Entreprise / ministère : suivi d'usage SAV de chaque ménage de leur périmètre.
  const [suiviFilter, setSuiviFilter] = useState<FiltreSuivi>("tous");
  const [compteursSuivi, setCompteursSuivi] = useState<CompteursSuiviMenages | null>(null);
  const [menageSuivis, setMenageSuivis] = useState<MenageItem | null>(null);

  const chargerMenages = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchTousMenages({
        region: regionFilter || undefined,
        canal: canalFilter || undefined,
        lot: lotFilter || undefined,
        search: search.trim() || undefined,
      });
      setMenages(data.items);
      setCompteurs(data.compteurs);
      setCompteursSuivi(data.compteurs_suivi ?? null);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger la liste des ménages importés.",
      );
    } finally {
      setLoading(false);
    }
  }, [regionFilter, canalFilter, lotFilter, search]);

  useEffect(() => {
    void chargerMenages();
  }, [chargerMenages]);

  const reinitialiserFiltres = () => {
    setSearch("");
    setRegionFilter("");
    setCanalFilter("");
    setSexeFilter("");
    setSuiviFilter("tous");
    if (lotFilter) {
      setSearchParams({});
    }
  };

  const handlePurgerMenages = async () => {
    setPurging(true);
    setError("");
    setStatusMessage("");
    try {
      const res = await deleteImportedMenages(lotFilter || undefined);
      setConfirmOpen(false);
      setStatusMessage(`${res.elements_supprimes} ménage(s) importé(s) supprimé(s) en base.`);
      await chargerMenages();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer les données ménages.",
      );
    } finally {
      setPurging(false);
    }
  };

  const confirmerSuppressionMenage = async () => {
    if (!menageASupprimer) return;
    setSuppressionEnCours(true);
    setError("");
    setStatusMessage("");
    try {
      await deleteMenage(menageASupprimer.id);
      setStatusMessage(`Ménage ${menageASupprimer.numero_serie ?? ""} supprimé.`);
      setMenageASupprimer(null);
      await chargerMenages();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Suppression du ménage impossible.");
      setMenageASupprimer(null);
    } finally {
      setSuppressionEnCours(false);
    }
  };

  /** Superadmin : une cellule vide est signalée « Manquant » (anomalie de données). */
  const cellule = (valeur: ReactNode): ReactNode => {
    const vide = valeur === null || valeur === undefined || (typeof valeur === "string" && valeur.trim() === "");
    if (!vide) return valeur;
    return isSuperAdmin ? (
      <span style={{ color: "#dc2626", fontSize: 11, fontWeight: 700 }} title="Donnée manquante (signalée dans les anomalies)">
        Manquant
      </span>
    ) : (
      "-"
    );
  };

  const aDesFiltresActifs = Boolean(
    search || regionFilter || canalFilter || sexeFilter || lotFilter || suiviFilter !== "tous",
  );

  const menagesAffiches = menages.filter(
    (m) =>
      (!sexeFilter || normaliserSexe(m.lahy_vavy || m.sexe).code === sexeFilter) &&
      (!isLectureSeule || correspondFiltreSuivi(m.suivis ?? [], suiviFilter)),
  );

  const pagination = usePagination(menagesAffiches, {
    resetKey: `${search}|${regionFilter}|${canalFilter}|${sexeFilter}|${lotFilter}|${suiviFilter}`,
  });

  return (
    <>
      <PageHeader
        title={
          isEntreprise
            ? "Ménages liés à vos produits"
            : isMinistere
              ? "Ménages de vos projets"
              : "Ménages importés"
        }
        subtitle={
          isEntreprise
            ? `${compteurs.total} ménage(s) ayant reçu, acheté ou suivi un produit de vos lots (anciens et récents mouvements)`
            : isMinistere
              ? `${compteurs.total} ménage(s) bénéficiaires de vos projets ou concernés par leurs mouvements`
              : `${compteurs.total} ménage(s) enregistré(s) en base`
        }
      />

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.75rem",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "1rem",
        }}
      >
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher par nom, n° de série, fokontany, commune, région, CIN, téléphone..."
          style={{
            flex: "1 1 260px",
            maxWidth: 420,
            padding: "0.5rem 0.75rem",
            borderRadius: "0.5rem",
            border: "1px solid var(--line)",
          }}
        />
        <select
          aria-label="Filtrer par région"
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          style={{
            padding: "0.5rem 0.75rem",
            borderRadius: "0.5rem",
            border: "1px solid var(--line)",
          }}
        >
          <option value="">Toutes les régions</option>
          {REGIONS_MADAGASCAR.map((r) => (
            <option key={r.nom} value={r.nom}>
              {r.nom}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrer par canal"
          value={canalFilter}
          onChange={(e) => setCanalFilter(e.target.value as Exclude<CanalMenage, "non-définis"> | "")}
          style={{
            padding: "0.5rem 0.75rem",
            borderRadius: "0.5rem",
            border: "1px solid var(--line)",
          }}
        >
          <option value="">Tous les canaux</option>
          <option value="vente">
            {isEntreprise ? "Vente finale par agent terrain" : "Vente"}
          </option>
          <option value="distribution">Distribution</option>
        </select>
        <select
          aria-label="Filtrer par sexe"
          value={sexeFilter}
          onChange={(e) =>
            setSexeFilter(
              e.target.value as "" | "FEMME" | "HOMME" | "INCONNU",
            )
          }
          style={{
            padding: "0.5rem 0.75rem",
            borderRadius: "0.5rem",
            border: "1px solid var(--line)",
          }}
        >
          <option value="">Tous les sexes</option>
          <option value="FEMME">♀ Femme (Vavy)</option>
          <option value="HOMME">♂ Homme (Lahy)</option>
          <option value="INCONNU">— Non précisé</option>
        </select>
        {isLectureSeule && (
          <select
            aria-label="Filtrer par suivi d'usage"
            value={suiviFilter}
            onChange={(e) => setSuiviFilter(e.target.value as FiltreSuivi)}
            style={{
              padding: "0.5rem 0.75rem",
              borderRadius: "0.5rem",
              border: "1px solid var(--line)",
            }}
          >
            {OPTIONS_FILTRE_SUIVI.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {aDesFiltresActifs && (
            <button
              type="button"
              className="btn"
              onClick={reinitialiserFiltres}
            >
              Réinitialiser les filtres
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => void chargerMenages()}
            disabled={loading}
          >
            {loading ? "Actualisation…" : "Actualiser"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={exportEnCours || compteurs.total === 0}
            title="Ménages filtrés par région, canal, lot et recherche (type de foyer inclus)"
            onClick={() => {
              setExportEnCours(true);
              setError("");
              exportMenagesExcel({
                region: regionFilter || undefined,
                canal: canalFilter || undefined,
                lot: lotFilter || undefined,
                search: search.trim() || undefined,
              })
                .catch((e: unknown) => setError(e instanceof Error ? e.message : "Export Excel impossible."))
                .finally(() => setExportEnCours(false));
            }}
          >
            {exportEnCours ? "Export…" : "Exporter Excel"}
          </button>
          {!isLectureSeule && (
            <>
              <button
                type="button"
                className="btn"
                style={{ color: "var(--danger-text)", borderColor: "var(--danger-border)" }}
                disabled={loading || purging || menages.length === 0}
                onClick={() => setConfirmOpen(true)}
              >
                Supprimer les données
              </button>
              <Link to="/admin/imports" className="btn primary">
                Importer un fichier Excel
              </Link>
            </>
          )}
        </div>
      </div>

      {statusMessage && (
        <p role="status" style={{ color: "var(--success-text)", marginBottom: "1rem" }}>
          {statusMessage}
        </p>
      )}

      {!isLectureSeule && confirmOpen && (
        <Modal title="Confirmer la suppression des données" onClose={() => !purging && setConfirmOpen(false)}>
          <p style={{ marginTop: 0 }}>
            Voulez-vous vraiment supprimer {lotFilter ? "les ménages du lot sélectionné" : "toutes les données ménages importées"} en base de données ?
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
            <button type="button" className="btn" disabled={purging} onClick={() => setConfirmOpen(false)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn primary"
              style={{ background: "#dc2626", borderColor: "#dc2626" }}
              disabled={purging}
              onClick={() => void handlePurgerMenages()}
            >
              {purging ? "Suppression…" : "Confirmer la suppression"}
            </button>
          </div>
        </Modal>
      )}

      {error && (
        <p role="alert" style={{ color: "var(--danger-text)", marginBottom: "1rem" }}>
          {error}
        </p>
      )}

      <div className="grid g3" style={{ marginBottom: 14 }}>
        <KpiCard label="Total ménages" value={compteurs.total} />
        <KpiCard
          tone="blue"
          label={isEntreprise ? "Vente finale par agent terrain" : "Vente"}
          value={compteurs.vente}
        />
        <KpiCard tone="green" label="Distribution" value={compteurs.distribution} />
      </div>

      {isLectureSeule && compteursSuivi && (
        <div className="grid g3" style={{ marginBottom: 14 }}>
          <KpiCard
            tone="green"
            label="Ménages suivis (SAV)"
            value={compteursSuivi.menages_suivis}
            note={`${compteursSuivi.jamais_suivis} jamais suivi(s)`}
          />
          <KpiCard tone="red" label="Incidents signalés" value={compteursSuivi.incidents} />
          <KpiCard
            tone="blue"
            label="Satisfaction moyenne"
            value={
              compteursSuivi.satisfaction_moyenne === null
                ? "—"
                : `${compteursSuivi.satisfaction_moyenne.toFixed(1)} / 5`
            }
          />
        </div>
      )}

      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>N°</th>
              <th>N° de série</th>
              <th>Nom et prénoms du chef de ménage</th>
              <th>Sexe</th>
              <th>Région (Faritra)</th>
              <th>District (Distrika)</th>
              <th>Commune (Kaominina)</th>
              <th>Fokontany</th>
              <th>Profession (Asa fanao)</th>
              <th>Type de foyer</th>
              <th>CIN</th>
              <th>Téléphone</th>
              <th>Adresse détaillée</th>
              <th>Personnes</th>
              <th>Adultes (Lehibe)</th>
              <th>Enfants (Ankizy)</th>
              <th>Sonia</th>
              {isLectureSeule && <th>Projet</th>}
              <th>Canal</th>
              {isLectureSeule && <th>Suivi d'usage</th>}
              {isSuperAdmin && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {pagination.pageItems.map((m) => {
              const canal = m.canal ?? "non-définis";
              return (
              <tr key={m.id}>
                <td>{m.numero_ordre ?? "-"}</td>
                <td className="mono">{m.numero_serie ?? "-"}</td>
                <td>
                  {cellule(
                    m.anarana_sy_fanampiny_loham_pianakaviana ||
                      m.nom_chef_menage ||
                      m.nom,
                  )}
                </td>
                <td><SexeBadge valeur={m.lahy_vavy || m.sexe} /></td>
                <td>
                  {m.faritra ?? m.region ? (
                    <Badge tone="grey">{m.faritra ?? m.region}</Badge>
                  ) : (
                    cellule(null)
                  )}
                </td>
                <td>{cellule(m.distrika ?? m.district)}</td>
                <td>{cellule(m.kaominina ?? m.commune)}</td>
                <td>{cellule(m.fokontany ?? m.village)}</td>
                <td>{cellule(m.asa_fanao ?? m.situation_professionnelle)}</td>
                <td>
                  {/* Ménages importés avant l'ajout de la colonne : vide sans alerte. */}
                  {m.type_foyer_requis ? cellule(m.type_foyer) : m.type_foyer || "-"}
                </td>
                <td className="mono">
                  {cellule(m.laharan_ny_karapanondro ?? m.cin)}
                </td>
                <td className="mono" style={{ whiteSpace: "nowrap" }}>
                  {cellule(formaterTelephoneMadagascar(m.laharana_telefaonina ?? m.telephone))}
                </td>
                <td>{cellule(m.adiresy_mazava ?? m.adresse)}</td>
                <td>
                  {cellule(m.isan_ny_ao_an_trano ?? m.nombre_personnes)}
                </td>
                <td>{cellule(m.lehibe ?? m.nombre_adultes)}</td>
                <td>{cellule(m.ankizy ?? m.nombre_enfants)}</td>
                <td>{m.sonia ?? "-"}</td>
                {isLectureSeule && (
                  <td>{m.projet?.titre ?? m.distribution?.nom_projet ?? "-"}</td>
                )}
                <td>
                  {canal === "vente" ? (
                    <Badge tone="blue">
                      {isEntreprise ? "Vente finale (agent)" : "Vente"}
                    </Badge>
                  ) : canal === "distribution" ? (
                    <Badge tone="green">Distribution</Badge>
                  ) : (
                    <Badge tone="grey">Non définis</Badge>
                  )}
                </td>
                {isLectureSeule && (
                  <td>
                    <button
                      type="button"
                      onClick={() => setMenageSuivis(m)}
                      title="Voir tous les suivis d'usage de ce ménage"
                      style={{ background: "none", border: 0, padding: 0, cursor: "pointer", textAlign: "left" }}
                    >
                      <ResumeSuivi suivis={m.suivis ?? []} />
                    </button>
                  </td>
                )}
                {isSuperAdmin && (
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn"
                        title="Modifier"
                        aria-label={`Modifier le ménage ${m.numero_serie ?? ""}`}
                        onClick={() => setMenageEdite(m)}
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        title="Supprimer"
                        aria-label={`Supprimer le ménage ${m.numero_serie ?? ""}`}
                        style={{ color: "var(--danger-text)", borderColor: "var(--danger-border)" }}
                        onClick={() => setMenageASupprimer(m)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
              );
            })}
            {!menagesAffiches.length && (
              <tr>
                <td colSpan={isLectureSeule ? 20 : isSuperAdmin ? 19 : 18} className="empty-cell">
                  {loading
                    ? "Chargement des ménages…"
                    : sexeFilter || suiviFilter !== "tous"
                      ? "Aucun ménage ne correspond aux filtres sélectionnés."
                      : isLectureSeule
                        ? "Aucun ménage n'est encore rattaché à votre périmètre."
                        : "Aucun ménage importé via Excel."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <TablePagination {...pagination} onPageChange={pagination.setPage} libelle="ménages" />
      </div>
      {menageEdite && (
        <MenageEditModal
          menage={menageEdite}
          onClose={() => setMenageEdite(null)}
          onSaved={(enregistre) => {
            setMenageEdite(null);
            setStatusMessage(`Ménage ${enregistre.numero_serie ?? ""} mis à jour en base.`);
            void chargerMenages();
          }}
        />
      )}
      {menageASupprimer && (
        <Modal title="Supprimer le ménage" onClose={() => !suppressionEnCours && setMenageASupprimer(null)}>
          <p style={{ marginTop: 0 }}>
            Supprimer définitivement le ménage{" "}
            <strong>
              {menageASupprimer.numero_serie ?? ""} —{" "}
              {menageASupprimer.anarana_sy_fanampiny_loham_pianakaviana ||
                menageASupprimer.nom_chef_menage ||
                menageASupprimer.nom}
            </strong>{" "}
            ? Un ménage qui a déjà reçu ou acheté un foyer ne peut pas être supprimé.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
            <button type="button" className="btn" disabled={suppressionEnCours} onClick={() => setMenageASupprimer(null)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn primary"
              style={{ background: "#dc2626", borderColor: "#dc2626" }}
              disabled={suppressionEnCours}
              onClick={() => void confirmerSuppressionMenage()}
            >
              {suppressionEnCours ? "Suppression…" : "Supprimer"}
            </button>
          </div>
        </Modal>
      )}
      {menageSuivis && (
        <Modal
          title={`Suivis d'usage — ${
            menageSuivis.anarana_sy_fanampiny_loham_pianakaviana ||
            menageSuivis.nom_chef_menage ||
            menageSuivis.nom ||
            "Ménage"
          }`}
          onClose={() => setMenageSuivis(null)}
        >
          <ListeSuivis suivis={menageSuivis.suivis ?? []} sujet="ce ménage" />
        </Modal>
      )}
    </>
  );
}
