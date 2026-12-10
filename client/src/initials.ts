export function initials(name: string): string {
  const [first = '?', second = ''] = Array.from(name.trim());
  return first.toUpperCase() + second.toLowerCase();
}
