export async function printAsync(_options: { html: string }): Promise<void> {
  return undefined;
}

export async function printToFileAsync(_options: { html: string }): Promise<{ uri: string }> {
  return { uri: "file:///mock/sentinel-packet.pdf" };
}
