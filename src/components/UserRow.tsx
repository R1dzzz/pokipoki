import type { ReactNode } from 'react'
import { go } from '../lib/router'
import Avatar from './Avatar'
import { Name } from './Name'
import Nameplate from './Nameplate'

type Person = { avatar: string; frame: string | null; accessory: string | null; photo?: string | null; display_name: string; verified?: boolean; nameplate?: string | null }

/** A player in a list. Tapping the face or name opens their profile; extra buttons go in children. */
export default function UserRow({ id, user, sub, to, online, children }: { id: string; user: Person; sub?: ReactNode; to?: string; online?: boolean; children?: ReactNode }) {
  return (
    <li className="card row">
      <button className="bare person grow" onClick={() => go(to ?? '/u/' + id)}>
        <Avatar id={user.avatar} frame={user.frame} accessory={user.accessory} photo={user.photo} size={46} online={online} />
        <span className="grow"><b><Nameplate id={user.nameplate}><Name verified={user.verified}>{user.display_name}</Name></Nameplate></b>{sub && <small className="muted">{sub}</small>}</span>
      </button>
      {children}
    </li>
  )
}
