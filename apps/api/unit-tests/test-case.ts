const compteurs = new Map<string, number>();

export function testCase(
  moduleName: string,
  detail: string,
  operation: () => void | Promise<void>,
): void {
  const numero = (compteurs.get(moduleName) ?? 0) + 1;
  compteurs.set(moduleName, numero);

  it(`test ${numero} - ${detail}`, async () => {
    try {
      await operation();
      console.log(`test ${numero} : OK ${moduleName} — ${detail}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`test ${numero} : KO ${moduleName} — ${detail} — ${message}`);
      throw error;
    }
  });
}
