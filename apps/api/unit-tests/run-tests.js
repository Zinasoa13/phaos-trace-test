const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const dossier = __dirname;
const fichierTemporaire = path.join(dossier, '.resultats-jest.json');
const jestBin = require.resolve('jest/bin/jest', {
  paths: [path.resolve(dossier, '..')],
});
const execution = spawnSync(
  process.execPath,
  [
    jestBin,
    '--config',
    path.join(dossier, 'jest.config.js'),
    '--runInBand',
    '--json',
    `--outputFile=${fichierTemporaire}`,
  ],
  { cwd: dossier, encoding: 'utf8' },
);

if (execution.stdout) process.stdout.write(execution.stdout);
if (execution.stderr) process.stderr.write(execution.stderr);

let resultats;
try {
  if (fs.existsSync(fichierTemporaire)) {
    resultats = JSON.parse(fs.readFileSync(fichierTemporaire, 'utf8'));
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Impossible de lire le résultat Jest : ${message}\n`);
} finally {
  if (fs.existsSync(fichierTemporaire)) fs.unlinkSync(fichierTemporaire);
}

const suites = resultats?.testResults ?? [];
const cas = suites.flatMap((suite) => {
  const moduleName = path.basename(suite.name).replace(/\.spec\.ts$/, '');
  const assertions = (suite.assertionResults ?? []).map((assertion) => ({
    module: moduleName,
    titre: assertion.title,
    statut: assertion.status,
    erreur: (assertion.failureMessages ?? []).join('\n').trim(),
  }));
  if (suite.status === 'failed' && assertions.every((test) => test.statut !== 'failed')) {
    assertions.push({
      module: moduleName,
      titre: 'test 1 - chargement du fichier de test',
      statut: 'failed',
      erreur: suite.message ?? suite.failureMessage ?? 'Échec sans détail fourni par Jest.',
    });
  }
  return assertions;
});
const reussis = cas.filter((test) => test.statut === 'passed').length;
const echoues = cas.filter((test) => test.statut === 'failed').length;
const ignores = cas.length - reussis - echoues;
const etat =
  execution.status === 0 && resultats?.success === true && echoues === 0
    ? 'OK'
    : 'ÉCHEC';
for (const test of cas) {
  const numero = test.titre.match(/^test\s+(\d+)\s*-/i)?.[1] ?? '?';
  const detail = test.titre.replace(/^test\s+\d+\s*-\s*/i, '');
  const statut =
    test.statut === 'passed' ? 'OK' : test.statut === 'failed' ? 'KO' : 'IGNORÉ';
  process.stdout.write(
    `test ${numero} : ${statut} ${test.module} — ${detail}\n`,
  );
}
const lignes = [
  '# Rapport des tests unitaires PHAOS TRACE',
  '',
  `- Exécution : ${new Date().toISOString()}`,
  `- État global : **${etat}**`,
  `- Modules exécutés : ${suites.length}`,
  `- Tests : ${cas.length} — ${reussis} OK, ${echoues} KO, ${ignores} ignoré(s)`,
  '',
  '## Résultats détaillés',
];

const groupes = new Map();
for (const test of cas) {
  const testsModule = groupes.get(test.module) ?? [];
  testsModule.push(test);
  groupes.set(test.module, testsModule);
}

for (const [moduleName, testsModule] of [...groupes].sort(([a], [b]) =>
  a.localeCompare(b),
)) {
  lignes.push('', `### ${moduleName}`);
  for (const test of testsModule) {
    const numero = test.titre.match(/^test\s+(\d+)\s*-/i)?.[1] ?? '?';
    const detail = test.titre.replace(/^test\s+\d+\s*-\s*/i, '');
    const statut =
      test.statut === 'passed' ? 'OK' : test.statut === 'failed' ? 'KO' : 'IGNORÉ';
    lignes.push(`- test ${numero} : ${statut} ${detail}`);
    if (test.erreur) {
      lignes.push(
        '  Erreur :',
        ...test.erreur.split(/\r?\n/).map((ligne) => `  ${ligne}`),
      );
    }
  }
}

if (execution.error) {
  lignes.push('', '## Erreurs d’exécution', '', `- ${execution.error.message}`);
}
if (cas.length === 0) {
  lignes.push('', '## Remarques', '', '- Jest n’a retourné aucun cas de test.');
}

fs.writeFileSync(path.join(dossier, 'rapport.md'), `${lignes.join('\n')}\n`);
process.exitCode = execution.status === 0 && resultats?.success === true ? 0 : execution.status ?? 1;
