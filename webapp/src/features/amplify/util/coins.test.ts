// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

import { describe, expect, it } from "vitest";
import {
  isMonthlyRule,
  monthCoins,
  monthlyCoins,
  monthlyRuleSentence,
  ordinal,
  coinsReady,
  readyWhen,
  COINS_NOT_CONNECTED,
  WALLETS_ON_WHEN_CONNECTED,
  walletsStatusText,
  NO_WALLET_NOTE,
  WALLET_UNKNOWN_NOTE,
  walletLine,
  convertedPoints,
  nextConversion,
  rateSentence,
  SCHEDULE_LABELS,
  coinNum,
  coinsText,
  conversionSentence,
  convertPoints,
  examplePoints,
  isCoinSchedule,
  pointsText,
  progressFraction,
  progressText,
  rateExample,
} from "./coins";

describe("convertPoints", () => {
  it("converts whole blocks only and carries the rest over", () => {
    expect(convertPoints(1240, 100, 10)).toEqual({ coins: 120, carried: 40 });
    expect(convertPoints(99, 100, 10)).toEqual({ coins: 0, carried: 99 });
    expect(convertPoints(300, 100, 10)).toEqual({ coins: 30, carried: 0 });
    expect(convertPoints(1240, 250, 30)).toEqual({ coins: 120, carried: 240 });
  });

  it("converts nothing below zero or without a positive block", () => {
    expect(convertPoints(-5, 100, 10)).toEqual({ coins: 0, carried: 0 });
    expect(convertPoints(500, 0, 10)).toEqual({ coins: 0, carried: 500 });
  });
});

describe("progress to the next Coins", () => {
  it("is points toward the next block over the block", () => {
    expect(progressFraction(40, 100)).toBe(0.4);
    expect(progressFraction(0, 100)).toBe(0);
    expect(progressText(40, 100)).toBe("40 / 100 points");
    expect(progressText(1250, 2000)).toBe("1,250 / 2,000 points");
  });

  it("stays between 0 and 1", () => {
    expect(progressFraction(150, 100)).toBe(1);
    expect(progressFraction(-3, 100)).toBe(0);
    expect(progressFraction(10, 0)).toBe(0);
  });
});

describe("conversionSentence", () => {
  it("states the rate and the schedule in plain words", () => {
    expect(conversionSentence(100, 10, "MONTHLY")).toBe(
      "Every 100 points becomes 10 Coins, automatically, monthly on the 1st.",
    );
    expect(conversionSentence(250, 20, "WEEKLY")).toBe("Every 250 points becomes 20 Coins, automatically, every Monday.");
    expect(conversionSentence(1000, 1, "DAILY")).toBe("Every 1,000 points becomes 1 Coin, automatically, every day.");
  });
});

describe("rateExample", () => {
  it("converts twelve and four tenths blocks, so it shows Coins and a carry-over", () => {
    expect(examplePoints(100)).toBe(1240);
    expect(rateExample(100, 10)).toEqual({ points: 1240, coins: 120, carried: 40 });
    expect(rateExample(250, 30)).toEqual({ points: 3100, coins: 360, carried: 100 });
  });

  it("leaves the carry-over out when there is none", () => {
    expect(rateExample(1, 2)).toEqual({ points: 12, coins: 24, carried: 0 });
  });

  it("has no example for a block below one", () => {
    expect(rateExample(0, 10)).toBeNull();
    expect(rateExample(100, 0)).toBeNull();
  });
});

describe("wording", () => {
  it("uses the singular for one", () => {
    expect(pointsText(1)).toBe("1 point");
    expect(pointsText(1240)).toBe("1,240 points");
    expect(coinsText(1)).toBe("1 Coin");
    expect(coinsText(0)).toBe("0 Coins");
  });

  it("knows the three schedules", () => {
    expect(Object.values(SCHEDULE_LABELS)).toEqual(["Monthly, on the 1st", "Weekly, on Mondays", "Daily"]);
    expect(isCoinSchedule("WEEKLY")).toBe(true);
    expect(isCoinSchedule("weekly")).toBe(false);
    expect(isCoinSchedule(null)).toBe(false);
  });
});

describe("the My points & Coins band", () => {
  it("says the rate in plain words", () => {
    expect(rateSentence(100, 10)).toBe("Every 100 points becomes 10 Coins, automatically.");
  });

  it("works out the next conversion day for each schedule", () => {
    const wed = new Date("2026-11-25T15:00:00Z");
    expect(nextConversion("MONTHLY", wed).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(nextConversion("WEEKLY", wed).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(nextConversion("DAILY", wed).toISOString()).toBe("2026-11-26T00:00:00.000Z");
    // On a Monday the next run is the Monday after; in December the next month is January.
    expect(nextConversion("WEEKLY", new Date("2026-11-30T01:00:00Z")).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(nextConversion("MONTHLY", new Date("2026-12-31T23:00:00Z")).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("counts converted points as all points less the held ones, never below zero", () => {
    expect(convertedPoints(1240, 40)).toBe(1200);
    expect(convertedPoints(10, 40)).toBe(0);
  });

  it("leaves out the carry of the last conversion too, which still counts toward the next Coins", () => {
    expect(convertedPoints(1240, 0, 40)).toBe(1200);
    expect(convertedPoints(1240, 100, 40)).toBe(1100);
  });
});

describe("walletLine", () => {
  const wallet = { walletAddress: "0x12ab…9f3c", capturedAt: "2026-11-26T08:00:00Z" };

  it("names the wallet on record", () => {
    expect(walletLine(wallet, "captured")).toBe("Coins go to wallet 0x12ab…9f3c");
    expect(walletLine(wallet, "checking")).toBe("Coins go to wallet 0x12ab…9f3c");
    expect(walletLine(wallet, "unavailable")).toBe("Coins go to wallet 0x12ab…9f3c");
  });

  it("guides the caller to set up a wallet when the check found none", () => {
    expect(walletLine(null, "no-wallet")).toBe(NO_WALLET_NOTE);
    expect(walletLine(wallet, "no-wallet")).toBe(NO_WALLET_NOTE);
  });

  it("is neutral when the check couldn't run and nothing is on record, and silent while it runs", () => {
    expect(walletLine(null, "unavailable")).toBe(WALLET_UNKNOWN_NOTE);
    expect(walletLine(null, "checking")).toBeNull();
    expect(walletLine(undefined, "captured")).toBeNull();
  });
});

describe("fractional Coins", () => {
  it("converts 1 point = 0.01 Coins in cents, without float noise", () => {
    expect(convertPoints(37, 1, 0.01)).toEqual({ coins: 0.37, carried: 0 });
    expect(convertPoints(25, 10, 2.5)).toEqual({ coins: 5, carried: 5 });
  });
  it("shows Coin amounts with up to 2 decimal places", () => {
    expect(coinsText(0.37)).toBe("0.37 Coins");
    expect(coinsText(1)).toBe("1 Coin");
    expect(coinNum(1250.5)).toBe("1,250.5");
    expect(rateSentence(1, 0.01)).toBe("Every 1 point becomes 0.01 Coins, automatically.");
    expect(rateExample(1, 0.01)).toEqual({ points: 12, coins: 0.12, carried: 0 });
  });
});

describe("walletsStatusText", () => {
  it("reads Off while the Coins service isn't connected, whatever the switch says", () => {
    expect(walletsStatusText(false, true)).toBe(`Off · ${COINS_NOT_CONNECTED}`);
    expect(walletsStatusText(true, true)).toBe(`Off · ${COINS_NOT_CONNECTED} · ${WALLETS_ON_WHEN_CONNECTED}`);
    expect(walletsStatusText(true, false)).toBe("On");
    expect(walletsStatusText(false, false)).toBe("Off");
    expect(walletsStatusText(null, false)).toBe("Checking…");
  });
});

describe("coinsReady", () => {
  const rate = { blockPoints: 10, blockCoins: 1 };
  it("counts whole blocks in the held points and the carry", () => {
    expect(coinsReady({ ...rate, heldPoints: 10, carryPoints: 0 })).toBe(1);
    expect(coinsReady({ ...rate, heldPoints: 7, carryPoints: 5 })).toBe(1);
    expect(coinsReady({ ...rate, heldPoints: 9, carryPoints: 0 })).toBe(0);
  });
  it("is 0 for points below zero (reversals) or a rate without a block", () => {
    expect(coinsReady({ ...rate, heldPoints: -20, carryPoints: 0 })).toBe(0);
    expect(coinsReady({ blockPoints: 0, blockCoins: 1, heldPoints: 50, carryPoints: 0 })).toBe(0);
  });
  it("says when the ready Coins are sent", () => {
    expect(readyWhen(true)).toBe("Sent at the next conversion");
    expect(readyWhen(false)).toBe("Sent once Coins go to wallets");
  });
});

describe("the monthly rule", () => {
  const base = {
    walletsEnabled: true,
    blockPoints: 100,
    blockCoins: 10,
    schedule: "MONTHLY" as const,
    heldPoints: 0,
    carryPoints: 0,
    pointsTowardNext: 0,
    coinsReceived: 0,
    wallet: null,
  };

  it("converts all of a month's points at the rate, in whole cents", () => {
    expect(monthCoins(150, 100, 10)).toBe(15);
    expect(monthCoins(37, 1, 0.01)).toBe(0.37);
    expect(monthCoins(100, 3, 1)).toBe(33.33);
    expect(monthCoins(25, 10, 2.5)).toBe(6.25);
    expect(monthCoins(0, 100, 10)).toBe(0);
    expect(monthCoins(150, 0, 10)).toBe(0);
  });

  it("reads this month against the target, and is null for the older block rule", () => {
    expect(monthlyCoins(base)).toBeNull();
    expect(isMonthlyRule(base)).toBe(false);
    const below = { ...base, rule: "MONTHLY_THRESHOLD" as const, thresholdPoints: 100, monthPoints: 60, conversionDay: 5, nextConversionOn: "2027-01-05", expiredPoints: 30 };
    expect(isMonthlyRule(below)).toBe(true);
    expect(monthlyCoins(below)).toEqual({
      threshold: 100,
      monthPoints: 60,
      toGo: 40,
      reached: false,
      coins: 0,
      convertsOn: "2027-01-05",
      conversionDay: 5,
      expiredPoints: 30,
    });
    const above = monthlyCoins({ ...below, monthPoints: 150 })!;
    expect([above.reached, above.toGo, above.coins]).toEqual([true, 0, 15]);
    expect(monthlyCoins({ ...below, monthPoints: -10 })!.monthPoints).toBe(0);
  });

  it("says the rule in plain words", () => {
    expect(monthlyRuleSentence(100, 100, 10, 5)).toBe(
      "Earn 100 points in a month and all of that month's points become Coins (100 points = 10 Coins) on the 5th " +
        "of the next month. Points don't carry over to the next month.",
    );
    expect([ordinal(1), ordinal(2), ordinal(3), ordinal(4), ordinal(11), ordinal(12), ordinal(13), ordinal(21), ordinal(22), ordinal(28)]).toEqual(
      ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "28th"],
    );
  });
});
