import React from "react"
import { MdOutlineBookmark } from "react-icons/md/index"
import Link from "./link"
import * as css from "./dashboard-button.css"

type DashboardButtonProps = {
  color?: string
}

export const DashboardButton = ({ color }: DashboardButtonProps) => {
  return (
    <div className={css.wrapper} style={{ color }}>
      <Link href="/dashboard" className={css.iconLink} aria-label="Dashboard">
        <MdOutlineBookmark size={32} />
      </Link>
      <div className={css.tooltip}>Go to my dashboard</div>
    </div>
  )
}
