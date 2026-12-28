export const Platform = {
  OS: "android",
  Version: 34,
  select<T>(specifics: Record<string, T | undefined>): T | undefined {
    return specifics.android ?? specifics.default;
  },
};
