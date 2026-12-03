import React, { useEffect, useState } from "react"
import { Popover, PopoverDisclosure, usePopoverState } from "reakit"
import { useCredentials } from "src/auth"
import { Environment, deploymentEnvironment } from "src/env"
import * as Dailp from "src/graphql/dailp"
import { loginHeader } from "src/pages/auth/user-auth.css"
import Link from "../link/link"
import { subtleButton } from "../subtle-button/subtle-button.css"
import { AccountActionsMenu } from "./account-actions-menu"

/**
 * Displays a list of actions for a signed in user.
 *
 * Since this component can optionally be used outside of a menu context,
 * its structure follows the ARIA-APG Disclosure Navigation Menu Example.
 * Implemented using Reakit's {@link PopoverDisclosure}.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/
 */
export const AccountMenu = () => {
  let menuState = usePopoverState({ gutter: 0, placement: "bottom-start" })
  let [{ data }] = Dailp.useUserInfoQuery()

  return (
    <>
      <PopoverDisclosure {...menuState} className={subtleButton}>
        {data?.userInfo?.email}
      </PopoverDisclosure>
      <Popover {...menuState}>
        <AccountActionsMenu {...data?.userInfo} />
      </Popover>
    </>
  )
}

export const LoginHeaderButton = ({
  className,
}: { className?: string } = {}) => {
  const [isClient, setIsClient] = useState(false)
  const token = useCredentials()

  useEffect(() => {
    setIsClient(true)
  }, [])

  // FIXME remove this flag when DAILP TI launches in a stable form
  if (deploymentEnvironment === Environment.Production) {
    return null
  }

  if (!isClient) {
    return <div className={loginHeader}>Loading...</div>
  }

  return (
    <div className={loginHeader}>
      {token ? (
        <AccountMenu />
      ) : (
        <Link href="/auth/login" className={className}>
          Log in
        </Link>
      )}
    </div>
  )
}
