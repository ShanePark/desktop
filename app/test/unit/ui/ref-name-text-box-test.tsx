import assert from 'node:assert'
import { resolve } from 'node:path'
import { before, describe, it, mock } from 'node:test'
import * as React from 'react'
import { act } from 'react-dom/test-utils'

import type { watchKimeInputMode } from '../../../src/lib/kime-input-mode'
import type { RefNameTextBox as RefNameTextBoxType } from '../../../src/ui/lib/ref-name-text-box'
import { fireEvent, render, screen } from '../../helpers/ui/render'

const warning =
  'Hangul is blocked in branch names. Switch to English input to continue typing.'

let RefNameTextBox: typeof RefNameTextBoxType
let kimeModeListener: Parameters<typeof watchKimeInputMode>[0] | undefined

mock.module(resolve('app/src/lib/kime-input-mode.ts'), {
  namedExports: {
    watchKimeInputMode: (onModeChanged: typeof kimeModeListener) => {
      kimeModeListener = onModeChanged
      return () => {
        kimeModeListener = undefined
      }
    },
  },
})

before(async () => {
  RefNameTextBox = (await import('../../../src/ui/lib/ref-name-text-box'))
    .RefNameTextBox
})

describe('RefNameTextBox', () => {
  it('shows Kime mode before typing and tracks it only while focused', () => {
    const { rerender } = render(
      <RefNameTextBox label="Name" initialValue="" disallowHangul={true} />
    )
    const input = screen.getByLabelText('Name')

    assert.equal(kimeModeListener, undefined)
    act(() => input.focus())
    assert.ok(kimeModeListener)

    act(() => kimeModeListener?.('hangul'))
    assert.ok(screen.getByText('한'))
    rerender(
      <RefNameTextBox
        label="Name"
        initialValue="feature"
        disallowHangul={true}
      />
    )
    assert.ok(screen.getByText('한'))

    fireEvent.compositionUpdate(input, { data: 'ㅎ' })
    act(() => kimeModeListener?.('latin'))
    assert.equal(screen.queryByText('한'), null)

    act(() => kimeModeListener?.('hangul'))
    fireEvent.blur(window)
    assert.equal(kimeModeListener, undefined)
    assert.equal(screen.queryByText('한'), null)

    fireEvent.focus(window)
    assert.ok(kimeModeListener)
    act(() => kimeModeListener?.('hangul'))
    assert.ok(screen.getByText('한'))

    act(() => input.blur())
    assert.equal(kimeModeListener, undefined)
    assert.equal(screen.queryByText('한'), null)
  })

  it('warns about Hangul composition until non-Hangul letters are typed', () => {
    const { container } = render(
      <RefNameTextBox
        label="Name"
        initialValue="feature"
        disallowHangul={true}
      />
    )
    const input = screen.getByLabelText('Name') as HTMLInputElement

    assert.equal(screen.queryByText('한'), null)

    fireEvent.compositionUpdate(input, { data: 'ㅎ' })

    const indicator = screen.getByText('한')
    const description = container.querySelector('#branch-name-hangul-warning')
    assert.ok(description)
    assert.equal(description.textContent, warning)
    assert.ok(input.getAttribute('aria-describedby')?.includes(description.id))
    assert.equal(indicator.getAttribute('aria-hidden'), 'true')
    assert.equal(description.getAttribute('aria-live'), 'polite')

    fireEvent.input(input, {
      inputType: 'insertText',
      data: '1',
      target: { value: 'feature1' },
    })
    assert.ok(container.contains(indicator))

    fireEvent.input(input, {
      inputType: 'insertFromPaste',
      data: 'abc',
      target: { value: 'feature1abc' },
    })
    assert.ok(container.contains(indicator))

    fireEvent.input(input, {
      inputType: 'insertText',
      data: 'a',
      target: { value: 'feature1abca' },
    })
    assert.ok(!container.contains(indicator))
    assert.equal(description.textContent, '')
  })

  it('warns when filtering Hangul and clears the warning on blur', () => {
    const names: Array<string> = []
    render(
      <RefNameTextBox
        label="Name"
        initialValue="feature"
        disallowHangul={true}
        onValueChange={name => names.push(name)}
      />
    )
    const input = screen.getByLabelText('Name') as HTMLInputElement

    fireEvent.input(input, { target: { value: 'feature한글' } })

    assert.equal(input.value, 'feature')
    assert.deepEqual(names, [])
    assert.ok(screen.getByText('한'))

    fireEvent.blur(input)
    assert.equal(screen.queryByText('한'), null)
  })

  it('allows Hangul in fields without the restriction', () => {
    render(<RefNameTextBox label="Name" initialValue="" />)
    const input = screen.getByLabelText('Name') as HTMLInputElement

    fireEvent.compositionUpdate(input, { data: 'ㅎ' })
    fireEvent.input(input, { target: { value: '한글' } })

    assert.equal(input.value, '한글')
    assert.equal(screen.queryByText('한'), null)
  })
})
