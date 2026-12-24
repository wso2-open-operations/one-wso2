/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { Button, type ButtonProps } from "@wso2/oxygen-ui";
import { type ChangeEvent, type JSX, useRef } from "react";

/** A Button's props, with its click replaced by picking a file. */
export interface FilePickButtonProps extends Omit<ButtonProps, "onClick"> {
  /** The file types offered, as the input's `accept`. */
  accept: string;
  /** Called with the file picked. */
  onPick: (file: File) => void;
}

/** A Button that opens the browser's file picker and hands over the file picked. */
export default function FilePickButton({ accept, onPick, disabled, ...buttonProps }: FilePickButtonProps): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so picking the same file again still fires a change.
    event.target.value = "";
    if (file) onPick(file);
  }

  return (
    <>
      <Button {...buttonProps} disabled={disabled} onClick={() => inputRef.current?.click()} />
      <input ref={inputRef} type="file" accept={accept} hidden disabled={disabled} onChange={handleChange} />
    </>
  );
}
