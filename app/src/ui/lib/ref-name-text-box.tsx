import * as React from 'react'

import { watchKimeInputMode } from '../../lib/kime-input-mode'
import { removeHangul, sanitizedRefName } from '../../lib/sanitize-ref-name'
import { TextBox } from './text-box'
import { Ref } from './ref'
import { InputWarning } from './input-description/input-warning'
import { InputError } from './input-description/input-error'
import { AutocompletingInput, IAutocompletionProvider } from '../autocompletion'
import { AriaLiveContainer } from '../accessibility/aria-live-container'

const hangulWarningId = 'branch-name-hangul-warning'
const hangulWarningMessage =
  'Hangul is blocked in branch names. Switch to English input to continue typing.'

interface IRefNameProps {
  /**
   * The initial value for the ref name.
   *
   * Note that updates to this prop will be ignored.
   */
  readonly initialValue?: string

  /**
   * The label of the text box.
   */
  readonly label?: string | JSX.Element

  /**
   * The aria-labelledBy attribute for the text box.
   */
  readonly ariaLabelledBy?: string

  /**
   * The aria-describedby attribute for the text box.
   */
  readonly ariaDescribedBy?: string

  /**
   * Called when the user changes the ref name.
   *
   * A sanitized value for the ref name is passed.
   */
  readonly onValueChange?: (sanitizedValue: string) => void

  /**
   * Optional verb for the warning message.
   *
   * Warning message: Will be {this.props.warningMessageVerb ?? 'saved '} as{'
   * '} <Ref>{sanitizedValue}</Ref>.
   */
  readonly warningMessageVerb?: string

  /**
   * Callback used when the component loses focus.
   *
   * A sanitized value for the ref name is passed.
   */
  readonly onBlur?: (sanitizedValue: string) => void

  /**
   * Optional autocompletion provider. When provided, the text input will use
   * AutocompletingInput with alwaysAutocomplete enabled instead of a plain
   * TextBox.
   */
  readonly autocompletionProvider?: IAutocompletionProvider<object>

  /**
   * Optional placeholder text shown when the input is empty.
   */
  readonly placeholder?: string

  /**
   * Whether to drop Hangul characters as they are typed or pasted, so they
   * never appear in the text box.
   */
  readonly disallowHangul?: boolean
}

interface IRefNameState {
  readonly proposedValue: string
  readonly sanitizedValue: string
  readonly hangulInputDetected: boolean
  readonly kimeHangulMode: boolean
}

export class RefNameTextBox extends React.Component<
  IRefNameProps,
  IRefNameState
> {
  private textBoxRef = React.createRef<TextBox>()
  private autocompletingInputRef =
    React.createRef<AutocompletingInput<object>>()
  private focusedInput: HTMLInputElement | undefined
  private stopWatchingKimeInputMode: (() => void) | undefined

  public constructor(props: IRefNameProps) {
    super(props)
    this.state = {
      ...this.getStateForInitialValue(props.initialValue),
      hangulInputDetected: false,
      kimeHangulMode: false,
    }
  }

  private getStateForInitialValue(initialValue?: string) {
    const proposedValue = this.filterInput(initialValue || '')
    return {
      proposedValue,
      sanitizedValue: sanitizedRefName(proposedValue),
    }
  }

  public componentDidMount() {
    if (
      this.state.sanitizedValue !== this.props.initialValue &&
      this.props.onValueChange !== undefined
    ) {
      this.props.onValueChange(this.state.sanitizedValue)
    }
  }

  public componentWillReceiveProps(nextProps: IRefNameProps): void {
    if (
      nextProps.initialValue !== this.props.initialValue &&
      this.state.sanitizedValue === ''
    ) {
      this.setState(this.getStateForInitialValue(nextProps.initialValue))
    }
  }

  public componentWillUnmount() {
    this.detachKimeInputMode()
  }

  public render() {
    const showHangulWarning =
      this.state.kimeHangulMode || this.state.hangulInputDetected

    return (
      <div
        className="ref-name-text-box"
        onCompositionUpdate={
          this.props.disallowHangul ? this.onCompositionUpdate : undefined
        }
        onInput={this.props.disallowHangul ? this.onInput : undefined}
      >
        <div
          className="ref-name-field"
          onFocus={this.props.disallowHangul ? this.onFocus : undefined}
        >
          {this.renderTextInput(showHangulWarning)}
          {showHangulWarning && (
            <span
              className="ref-name-hangul-indicator"
              lang="ko"
              aria-hidden="true"
            >
              한
            </span>
          )}
        </div>
        {this.props.disallowHangul && (
          <AriaLiveContainer
            id={hangulWarningId}
            message={showHangulWarning ? hangulWarningMessage : null}
          />
        )}
        {this.renderRefValueWarningError()}
      </div>
    )
  }

  private renderTextInput(showHangulWarning: boolean) {
    const ariaDescribedBy =
      (this.props.ariaDescribedBy ?? '') +
      ` branch-name-warning` +
      ` branch-name-error` +
      (showHangulWarning ? ` ${hangulWarningId}` : '')

    if (this.props.autocompletionProvider !== undefined) {
      return (
        <AutocompletingInput
          ref={this.autocompletingInputRef}
          label={this.props.label}
          placeholder={this.props.placeholder}
          value={this.state.proposedValue}
          ariaLabelledBy={this.props.ariaLabelledBy}
          ariaDescribedBy={ariaDescribedBy}
          autocompletionProviders={[this.props.autocompletionProvider]}
          alwaysAutocomplete={this.state.proposedValue.length === 0}
          onValueChanged={this.onValueChange}
          onBlur={this.onBlur}
          completionSuffix=""
          anchorToCaret={false}
          anchorOffset={4}
        />
      )
    }

    return (
      <TextBox
        label={this.props.label}
        placeholder={this.props.placeholder}
        value={this.state.proposedValue}
        ref={this.textBoxRef}
        ariaLabelledBy={this.props.ariaLabelledBy}
        ariaDescribedBy={ariaDescribedBy}
        onValueChanged={this.onValueChange}
        onBlur={this.onBlur}
      />
    )
  }

  /**
   * Programmatically moves keyboard focus to the inner text input element if it can be focused
   * (i.e. if it's not disabled explicitly or implicitly through for example a fieldset).
   */
  public focus() {
    if (this.autocompletingInputRef.current !== null) {
      this.autocompletingInputRef.current.focus()
    } else if (this.textBoxRef.current !== null) {
      this.textBoxRef.current.focus()
    }
  }

  private filterInput(value: string): string {
    return this.props.disallowHangul ? removeHangul(value) : value
  }

  private onFocus = (event: React.FocusEvent) => {
    if (!(event.target instanceof HTMLInputElement)) {
      return
    }

    this.focusedInput = event.target
    window.addEventListener('focus', this.onWindowFocus)
    window.addEventListener('blur', this.onWindowBlur)
    this.onWindowFocus()
  }

  private onWindowFocus = () => {
    if (
      this.stopWatchingKimeInputMode !== undefined ||
      this.focusedInput !== document.activeElement ||
      !document.hasFocus()
    ) {
      return
    }

    this.stopWatchingKimeInputMode = watchKimeInputMode(mode => {
      if (
        this.focusedInput !== document.activeElement ||
        !document.hasFocus()
      ) {
        return
      }

      if (mode === 'latin') {
        this.clearHangulWarning()
      } else {
        this.setState({ kimeHangulMode: mode === 'hangul' })
      }
    })
  }

  private onWindowBlur = () => {
    this.stopKimeInputMode()
    this.clearHangulWarning()
  }

  private stopKimeInputMode() {
    this.stopWatchingKimeInputMode?.()
    this.stopWatchingKimeInputMode = undefined
  }

  private detachKimeInputMode() {
    window.removeEventListener('focus', this.onWindowFocus)
    window.removeEventListener('blur', this.onWindowBlur)
    this.focusedInput = undefined
    this.stopKimeInputMode()
  }

  private clearHangulWarning() {
    if (this.state.kimeHangulMode || this.state.hangulInputDetected) {
      this.setState({ kimeHangulMode: false, hangulInputDetected: false })
    }
  }

  private onCompositionUpdate = (event: React.CompositionEvent) => {
    if (removeHangul(event.data) !== event.data) {
      this.setState({ hangulInputDetected: true })
    }
  }

  private onInput = (event: React.FormEvent<HTMLDivElement>) => {
    const { data, inputType } = event.nativeEvent as InputEvent

    // Digits, punctuation and deletion can also come from a Korean IME.
    if (
      inputType === 'insertText' &&
      data &&
      /\p{Letter}/u.test(data) &&
      removeHangul(data) === data
    ) {
      this.setState({ hangulInputDetected: false })
    }
  }

  private onValueChange = (value: string) => {
    const proposedValue = this.filterInput(value)
    const sanitizedValue = sanitizedRefName(proposedValue)
    const previousSanitizedValue = this.state.sanitizedValue

    this.setState({ proposedValue, sanitizedValue })

    if (proposedValue !== value) {
      this.setState({ hangulInputDetected: true })
    }

    if (sanitizedValue === previousSanitizedValue) {
      return
    }

    if (this.props.onValueChange === undefined) {
      return
    }

    this.props.onValueChange(sanitizedValue)
  }

  private onBlur = (proposedValue: string) => {
    this.detachKimeInputMode()
    this.clearHangulWarning()

    if (this.props.onBlur !== undefined) {
      // It's possible (although rare) that we receive the onBlur
      // event before the sanitized value has been committed to the
      // state so we need to use the value received from the onBlur
      // event instead of the one stored in state.
      this.props.onBlur(sanitizedRefName(this.filterInput(proposedValue)))
    }
  }

  private renderRefValueWarningError() {
    const { proposedValue, sanitizedValue } = this.state

    if (proposedValue === sanitizedValue) {
      return null
    }

    // If the proposed value ends up being sanitized as
    // an empty string we show a message saying that the
    // proposed value is invalid.
    if (sanitizedValue.length === 0) {
      return (
        <InputError
          id="branch-name-error"
          className="warning-helper-text"
          trackedUserInput={proposedValue}
          ariaLiveMessage={`Error: ${proposedValue} is not a valid name.`}
        >
          <Ref>{proposedValue}</Ref> is not a valid name.
        </InputError>
      )
    }

    return (
      <InputWarning
        id="branch-name-warning"
        className="warning-helper-text"
        trackedUserInput={proposedValue}
        ariaLiveMessage={this.getWarningMessageAsString(sanitizedValue)}
      >
        <p>{this.renderWarningMessage(sanitizedValue)}</p>
      </InputWarning>
    )
  }

  private getWarningMessageAsString(sanitizedValue: string): string {
    return `Warning: Will be ${
      this.props.warningMessageVerb ?? 'created '
    } as ${sanitizedValue}. Spaces and invalid characters have been replaced by hyphens.`
  }

  private renderWarningMessage(sanitizedValue: string) {
    return (
      <>
        Will be {this.props.warningMessageVerb ?? 'created'} as{' '}
        <Ref>{sanitizedValue}</Ref>.{' '}
        <span className="sr-only">
          Spaces and invalid characters have been replaced by hyphens.
        </span>
      </>
    )
  }
}
