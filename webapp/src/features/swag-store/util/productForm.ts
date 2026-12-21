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

import type { SwagStoreAdminProduct, SwagStoreProductImage, SwagStoreProductInput } from "../api/swagStoreTypes";
import { PHOTO_VIEWS } from "./photos";

/** The product editor's basics, as the inputs hold them: numbers stay text until saved. */
export interface ProductForm {
  readonly name: string;
  /** Empty lets the backend make one from the name. */
  readonly slug: string;
  readonly description: string;
  readonly categoryId: string;
  readonly price: string;
  readonly restockPolicy: "RESTOCKABLE" | "LIMITED";
  /** Empty for no limit. */
  readonly maxPerUser: string;
  /** One per view; uploads land here and are saved with the rest of the form. */
  readonly images: readonly SwagStoreProductImage[];
  readonly alternatives: readonly string[];
}

export const EMPTY_PRODUCT_FORM: ProductForm = {
  name: "",
  slug: "",
  description: "",
  categoryId: "",
  price: "",
  restockPolicy: "RESTOCKABLE",
  maxPerUser: "",
  images: [],
  alternatives: [],
};

export type ProductFormErrors = Partial<Record<"name" | "slug" | "description" | "price" | "maxPerUser", string>>;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const WHOLE = /^\d+$/;
const HEX = /^#[0-9A-Fa-f]{6}$/;

const wholeIn = (text: string, min: number, max: number) =>
  WHOLE.test(text.trim()) && Number(text) >= min && Number(text) <= max;

/** What is wrong with the basics, by field. Empty when the form can be saved. The backend checks again. */
export function checkProductForm(form: ProductForm): ProductFormErrors {
  const errors: ProductFormErrors = {};
  if (!form.name.trim()) errors.name = "Enter a name.";
  else if (form.name.trim().length > 200) errors.name = "At most 200 characters.";
  if (form.slug.trim() && !SLUG.test(form.slug.trim())) errors.slug = "Use lower-case letters, numbers and single hyphens.";
  if (form.description.length > 2000) errors.description = "At most 2,000 characters.";
  if (!wholeIn(form.price, 1, 1_000_000)) errors.price = "A whole number from 1 to 1,000,000.";
  if (form.maxPerUser.trim() && !wholeIn(form.maxPerUser, 1, 99)) {
    errors.maxPerUser = "A whole number from 1 to 99, or empty for no limit.";
  }
  return errors;
}

/** The request body for a form that passed checkProductForm. */
export function productInputOf(form: ProductForm): SwagStoreProductInput {
  const slug = form.slug.trim();
  return {
    name: form.name.trim(),
    ...(slug ? { slug } : {}),
    description: form.description.trim(),
    categoryId: form.categoryId || null,
    price: Number(form.price),
    restockPolicy: form.restockPolicy,
    maxPerUser: form.maxPerUser.trim() ? Number(form.maxPerUser) : null,
    // Paths are sent even when a photo has no url right now (it can't be signed), so nothing is lost.
    images: [...form.images]
      .sort((a, b) => PHOTO_VIEWS.indexOf(a.view) - PHOTO_VIEWS.indexOf(b.view))
      .map((i) => ({ view: i.view, path: i.path, alt: i.alt.trim() })),
    alternatives: [...form.alternatives],
  };
}

/** A saved product as the editor's form. */
export function productFormOf(product: SwagStoreAdminProduct): ProductForm {
  return {
    name: product.name,
    slug: product.slug,
    description: product.description,
    categoryId: product.categoryId ?? "",
    price: String(product.price),
    restockPolicy: product.restockPolicy,
    maxPerUser: product.maxPerUser === null ? "" : String(product.maxPerUser),
    images: [...product.images],
    alternatives: [...product.alternatives],
  };
}

/** Whether an option is named like a colour, such as Colour, Color or Strap colour. Its values can have swatches. */
export const isColourOption = (name: string): boolean => /colou?r/i.test(name);

/** An option as the options editor holds it. An empty swatch means none. */
export interface OptionDraft {
  readonly name: string;
  readonly values: readonly { readonly value: string; readonly swatchHex: string }[];
}

/** The first thing wrong with a set of options, or undefined when it can be saved. */
export function checkOptions(options: readonly OptionDraft[]): string | undefined {
  const names = new Map<string, string>();
  for (const option of options) {
    const name = option.name.trim();
    if (!name) return "Every option needs a name.";
    const firstName = names.get(name.toLowerCase());
    if (firstName) return `There are two options called ${firstName}.`;
    names.set(name.toLowerCase(), name);
    if (option.values.length === 0) return `${name} needs at least one value.`;
    // Lower-cased value → its first spelling, so a clash is named as first written.
    const values = new Map<string, string>();
    for (const v of option.values) {
      const value = v.value.trim();
      if (!value) return `${name} has an empty value.`;
      const first = values.get(value.toLowerCase());
      if (first) return `${name} has the value ${first} twice.`;
      values.set(value.toLowerCase(), value);
      if (v.swatchHex.trim() && !HEX.test(v.swatchHex.trim())) return `${value}'s swatch must be a colour like #1A2B3C.`;
    }
  }
  return undefined;
}
