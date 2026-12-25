"use client";
import { Action, api, useData } from "@/components/studio/client";
import { Loading } from "@/components/ui/Loading";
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
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <Loading label="Loading team" rows />;
  const manage = data.role !== "member";
  return (
    <>
      <h1>Studio team</h1>
      <p>Manage workspace access and invitations.</p>
      <div className="studio-grid">
        <div className="sheet">
          <div className="bar">
            <h2 className="m-0!">Members</h2>
            <span className="pill">{data.members.length} active</span>
          </div>
          {data.members.map((m) => (
            <div className="row" key={m.id}>
              <div className="flex items-center gap-3">
                <span className="initial" aria-hidden="true">
                  {m.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                </span>
                <div className="min-w-0">
                  <strong>{m.name}</strong>
                  <p>{m.email}</p>
                </div>
              </div>
              {data.role === "owner" && m.role !== "owner" ? (
                <Action
                  label="Save role"
                  variant="secondary"
                  submit={async (v) => {
                    await api("workspace/members/" + m.id, v, "PATCH");
                    await reload();
                  }}
                >
                  {roleSelect(m.role)}
                </Action>
              ) : (
                <span className="pill capitalize">{m.role}</span>
              )}
              {manage && m.role !== "owner" && (
                <Action
                  label="Remove"
                  variant="danger"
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
            <p className="row" key={i.id}>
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
                <input
                  type="email"
                  name="email"
                  autoComplete="off"
                  spellCheck={false}
                  required
                />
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
