/** The two letters on an avatar: "hayden" → "Ha", "Uni" → "Un". First upper, second lower. */
export function initials(name: string): string {
  const [first = '?', second = ''] = Array.from(name.trim());
  return first.toUpperCase() + second.toLowerCase();
}
