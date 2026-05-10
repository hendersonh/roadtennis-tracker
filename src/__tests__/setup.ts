import "@testing-library/jest-dom";
import { vi } from "vitest";

// Mock lucide-react icons so they render as simple text/div elements during unit tests
vi.mock("lucide-react", () => {
  return {
    Trophy: () => "TrophyIcon",
    Users: () => "UsersIcon",
    Flame: () => "FlameIcon",
    TrendingUp: () => "TrendingUpIcon",
    Plus: () => "PlusIcon",
    Search: () => "SearchIcon",
    Award: () => "AwardIcon",
    Calendar: () => "CalendarIcon",
    Play: () => "PlayIcon",
    ShieldAlert: () => "ShieldAlertIcon",
    ChevronRight: () => "ChevronRightIcon",
    Sparkles: () => "SparklesIcon",
  };
});
