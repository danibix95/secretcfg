type Name = string

export function greetings(name: Name) {
  // biome-ignore lint/suspicious/noConsole: temporary
  console.info(name)
}
