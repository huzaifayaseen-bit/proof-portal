"use client";
import { Action, api, useData } from "@/components/studio/client";
type Person = { id: string; email: string; name: string; role: string };
function roleSelect(role: string) {
  return (
    <select aria-label="Role" name="role" defaultValue={role}>
      <option value="member">Member</option>
      <option value="admin">Admin</option>
    </select>
  );
}
export default function Team() {
  const { data, error, reload } = useData<{
    members: Person[];
    invites: Person[];
    role: string;
  }>("workspace/members");
  if (!data) return <p>{error || "Loading team…"}</p>;
  const manage = data.role !== "member";
  return (
    <>
      <h1>Studio team</h1>
      <div className="studio-grid">
        <div className="sheet">
          <h2>Members</h2>
          {data.members.map((m) => (
            <div className="row" key={m.id}>
              <div>
                <strong>{m.name}</strong>
                <p>{m.email}</p>
              </div>
              {data.role === "owner" && m.role !== "owner" ? (
                <Action
                  label="Save role"
                  submit={async (v) => {
                    await api("workspace/members/" + m.id, v, "PATCH");
                    await reload();
                  }}
                >
                  {roleSelect(m.role)}
                </Action>
              ) : (
                m.role
              )}
              {manage && m.role !== "owner" && (
                <Action
                  label="Remove"
                  submit={async () => {
                    if (confirm("Remove " + m.name + "?")) {
                      await api(
                        "workspace/members/" + m.id,
                        undefined,
                        "DELETE",
                      );
                      await reload();
                    }
                  }}
                />
              )}
            </div>
          ))}
          {data.invites.length > 0 && <h2>Pending invitations</h2>}
          {data.invites.map((i) => (
            <p key={i.id}>
              {i.email} · {i.role}
            </p>
          ))}
        </div>
        <section className="sheet self-start">
          <h2>Invite a teammate</h2>
          {manage ? (
            <Action
              label="Send invitation"
              submit={async (v) => {
                await api("workspace/invites", v);
                await reload();
              }}
            >
              <label>
                Email
                <input type="email" name="email" required />
              </label>
              <label>Role{roleSelect("member")}</label>
            </Action>
          ) : (
            <p>Only owners and admins can invite people.</p>
          )}
        </section>
      </div>
    </>
  );
}
