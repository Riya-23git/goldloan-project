/**
 * ============================================================================
 * RECORD FORMS — customer, user and branch
 * ============================================================================
 *
 * Three screens replacing 2,912 lines (CustomerForm 1,277 + UserForm 1,237 +
 * BranchForm 398).
 *
 * They live together for the same reason the registers do: they are the same
 * screen with a different field set. Separating them is what let the originals
 * drift into three different phone-number validators and three different
 * approaches to edit-vs-create.
 *
 * WHAT `useForm` TOOK OVER
 *   State, validation, error placement, dirty tracking and draft persistence.
 *   What remains in each component below is genuinely specific: which fields
 *   exist, what the rules are, and where it posts.
 *
 * VALIDATION TIMING
 *   On blur and on submit — never on keystroke. Telling someone their phone
 *   number is invalid while they are still typing it is noise, and it trains
 *   people to ignore the error area.
 *
 * ── A NOTE ON AADHAAR ─────────────────────────────────────────────────────
 *   Customer Aadhaar is entered here but deliberately excluded from the
 *   autosaved draft (see utils/draftStorage). A branch machine is shared; a
 *   draft must not outlive the customer's visit as a copy of their identity
 *   document.
 */

import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import Api from "../api/api";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";
import {
  useForm, required, phone, email as emailRule, pincode, aadhaar,
} from "../utils/useForm";
import { log } from "../utils/logger";

import {
  Page, Panel, Button, Actions, Grid, Field, Input, Select,
  Segmented, Note, Loading,
} from "../Components/ui";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const Shell = ({ children }) => (
  <>
    <Header />
    <div className="app-body">
      <MenuBar />
      {children}
    </div>
  </>
);

/* ---------------------------------------------------------------------------
   Shared shell for a create/edit form
   ---------------------------------------------------------------------------
   Handles the parts every record form repeats: load-on-edit, the busy state,
   the unsaved-changes warning, and the cancel/save pair.
   --------------------------------------------------------------------------- */
function RecordForm({
  title, subtitle, form, loading, busy, onCancel, children, saveLabel = "Save",
}) {
  // Warn before losing entry. The old forms let a stray back button discard
  // ten minutes of work without a word.
  useEffect(() => {
    if (!form.dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [form.dirty]);

  if (loading) {
    return <Page title={title}><Loading rows={6} /></Page>;
  }

  return (
    <Page
      title={title}
      subtitle={subtitle}
      actions={<Button variant="ghost" onClick={onCancel}>Cancel</Button>}
    >
      {form.draft && (
        <Note tone="warn" title="You have an unfinished entry.">
          <Actions align="left">
            <Button size="sm" variant="secondary" onClick={form.applyDraft}>Restore it</Button>
            <Button size="sm" variant="ghost" onClick={form.dismissDraft}>Start fresh</Button>
          </Actions>
        </Note>
      )}

      <form onSubmit={form.submit} noValidate>
        {children}

        {form.errorList.length > 1 && (
          <Note tone="debit" title={`${form.errorList.length} fields need attention`}>
            {form.errorList.map((e) => e.message).join(" ")}
          </Note>
        )}

        <Actions align="right">
          <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
          <Button variant="primary" type="submit" busy={busy} busyLabel="Saving">
            {saveLabel}
          </Button>
        </Actions>
      </form>
    </Page>
  );
}

/* ===========================================================================
   CUSTOMER
   =========================================================================== */

export function CustomerForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const customerId = location.state?.customer_id;
  const isEdit = !!customerId;

  const { guard, isSubmitting } = useSubmitGuard();
  const [loading, setLoading] = useState(isEdit);

  const form = useForm({
    draftKey: isEdit ? null : "customerForm",
    initial: {
      first_name: "", last_name: "", phone_number: "", alter_phone_number: "",
      email: "", gender: "", date_of_birth: "",
      address: "", city: "", district: "", state: "", country: "India", pincode: "",
      aadhar_card_number: "", id_card_type: "AADHAR", id_card_number: "",
    },
    rules: {
      first_name: required("a first name"),
      phone_number: phone,
      email: emailRule,
      pincode,
      aadhar_card_number: aadhaar,
    },
    onSubmit: (v) => save(v),
  });

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const { data } = await Api.get(`/customer/getCustomer/${customerId}`);
        if (data?.data) form.reset({ ...form.values, ...data.data });
      } catch (err) {
        toast.fromError(err, "Could not load this customer");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, isEdit]);

  const save = guard(async (v) => {
    try {
      if (isEdit) {
        await Api.put(`/customer/updateCustomer/${customerId}`, v);
        toast.success("Customer updated");
      } else {
        await Api.post("/customer/addCustomer", v);
        toast.success("Customer added");
      }
      navigate("/CustomerDetails");
      return true;
    } catch (err) {
      log.sensitive("customer save failed", { isEdit });
      toast.fromError(err, "Could not save this customer");
      return false;
    }
  });

  return (
    <Shell>
      <RecordForm
        title={isEdit ? "Edit customer" : "New customer"}
        form={form}
        loading={loading}
        busy={isSubmitting}
        onCancel={() => navigate("/CustomerDetails")}
        saveLabel={isEdit ? "Save changes" : "Add customer"}
      >
        <Panel title="Identity">
          <Grid cols={2}>
            <Field label="First name" error={form.errors.first_name} required>
              {(a) => <Input {...a} {...form.field("first_name")} autoFocus />}
            </Field>
            <Field label="Last name">
              {(a) => <Input {...a} {...form.field("last_name")} />}
            </Field>
            <Field label="Date of birth">
              {(a) => <Input {...a} type="date" className="num" {...form.field("date_of_birth")} />}
            </Field>
            <Field label="Gender">
              <Segmented
                name="gender" label="Gender"
                value={form.values.gender}
                onChange={(v) => form.set("gender", v)}
                options={[
                  { value: "M", label: "Male" },
                  { value: "F", label: "Female" },
                  { value: "O", label: "Other" },
                ]}
              />
            </Field>
          </Grid>
        </Panel>

        <Panel title="Contact">
          <Grid cols={2}>
            <Field label="Phone" error={form.errors.phone_number} required>
              {(a) => <Input {...a} className="num" inputMode="numeric" {...form.field("phone_number")} />}
            </Field>
            <Field label="Alternate phone">
              {(a) => <Input {...a} className="num" inputMode="numeric" {...form.field("alter_phone_number")} />}
            </Field>
            <Field label="Email" error={form.errors.email}>
              {(a) => <Input {...a} type="email" {...form.field("email")} />}
            </Field>
          </Grid>
        </Panel>

        <Panel title="Address">
          <Field label="Street">
            {(a) => <textarea {...a} className="ui-input" rows={2} {...form.field("address")} />}
          </Field>
          <Grid cols={4}>
            <Field label="City">{(a) => <Input {...a} {...form.field("city")} />}</Field>
            <Field label="District">{(a) => <Input {...a} {...form.field("district")} />}</Field>
            <Field label="State">{(a) => <Input {...a} {...form.field("state")} />}</Field>
            <Field label="Pincode" error={form.errors.pincode}>
              {(a) => <Input {...a} className="num" inputMode="numeric" {...form.field("pincode")} />}
            </Field>
          </Grid>
        </Panel>

        <Panel title="KYC">
          <Grid cols={3}>
            <Field label="Document type">
              {(a) => (
                <Select {...a} {...form.field("id_card_type")}
                  options={[
                    { value: "AADHAR", label: "Aadhaar" },
                    { value: "PAN", label: "PAN" },
                    { value: "VOTER", label: "Voter ID" },
                    { value: "DL", label: "Driving licence" },
                  ]} />
              )}
            </Field>
            <Field label="Document number">
              {(a) => <Input {...a} className="num" {...form.field("id_card_number")} />}
            </Field>
            <Field
              label="Aadhaar"
              error={form.errors.aadhar_card_number}
              hint="Not kept in the autosaved draft."
            >
              {(a) => <Input {...a} className="num" inputMode="numeric" {...form.field("aadhar_card_number")} />}
            </Field>
          </Grid>
          <Note tone="neutral">
            A loan cannot be approved until these documents are verified.
          </Note>
        </Panel>
      </RecordForm>
    </Shell>
  );
}

/* ===========================================================================
   USER
   ===========================================================================
   Password handling is deliberately different between create and edit: on
   edit the field is absent entirely rather than blank. A blank password field
   on an edit form invites someone to "clear" a password, and invites the
   backend to interpret an empty string as a new one.
   =========================================================================== */

export function UserForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const userId = location.state?.user_id;
  const isEdit = !!userId;

  const { guard, isSubmitting } = useSubmitGuard();
  const [loading, setLoading] = useState(isEdit);
  const [branches, setBranches] = useState([]);

  const form = useForm({
    initial: {
      first_name: "", last_name: "", username: "", email: "", phone_number: "",
      role: "OPERATOR", status: "A", branch_id: "", password: "",
    },
    rules: {
      first_name: required("a first name"),
      username: required("a username"),
      phone_number: phone,
      email: emailRule,
      branch_id: required("a branch"),
      ...(isEdit ? {} : { password: required("a password") }),
    },
    onSubmit: (v) => save(v),
  });

  useEffect(() => {
    (async () => {
      try {
        const [b, u] = await Promise.all([
          Api.get("/branch", { params: { limit: 200 } }),
          isEdit ? Api.get(`/user/getUser/${userId}`) : Promise.resolve(null),
        ]);
        setBranches(b.data?.data ?? []);
        if (u?.data?.data) {
          const { password, password_hash, ...rest } = u.data.data;
          form.reset({ ...form.values, ...rest });
        }
      } catch (err) {
        toast.fromError(err, "Could not load this user");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isEdit]);

  const save = guard(async (v) => {
    const payload = { ...v };
    if (isEdit) delete payload.password;

    try {
      if (isEdit) {
        await Api.put(`/user/updateUser/${userId}`, payload);
        toast.success("User updated");
      } else {
        await Api.post("/user/addUser", payload);
        toast.success("User added");
      }
      navigate("/UserDetails");
      return true;
    } catch (err) {
      toast.fromError(err, "Could not save this user");
      return false;
    }
  });

  return (
    <Shell>
      <RecordForm
        title={isEdit ? "Edit user" : "New user"}
        form={form}
        loading={loading}
        busy={isSubmitting}
        onCancel={() => navigate("/UserDetails")}
        saveLabel={isEdit ? "Save changes" : "Add user"}
      >
        <Panel title="Person">
          <Grid cols={2}>
            <Field label="First name" error={form.errors.first_name} required>
              {(a) => <Input {...a} {...form.field("first_name")} autoFocus />}
            </Field>
            <Field label="Last name">{(a) => <Input {...a} {...form.field("last_name")} />}</Field>
            <Field label="Phone" error={form.errors.phone_number} required>
              {(a) => <Input {...a} className="num" inputMode="numeric" {...form.field("phone_number")} />}
            </Field>
            <Field label="Email" error={form.errors.email}>
              {(a) => <Input {...a} type="email" {...form.field("email")} />}
            </Field>
          </Grid>
        </Panel>

        <Panel title="Access">
          <Grid cols={2}>
            <Field label="Username" error={form.errors.username} required>
              {(a) => <Input {...a} className="num" autoComplete="off" {...form.field("username")} />}
            </Field>

            {!isEdit && (
              <Field label="Password" error={form.errors.password} required
                     hint="The user should change this at first sign-in.">
                {(a) => <Input {...a} type="password" autoComplete="new-password" {...form.field("password")} />}
              </Field>
            )}

            <Field label="Branch" error={form.errors.branch_id} required>
              {(a) => (
                <Select {...a} {...form.field("branch_id")} placeholder="Choose a branch"
                  options={branches.map((b) => ({
                    value: b.branch_id,
                    label: `${b.branch_name} (${b.branch_code})`,
                  }))} />
              )}
            </Field>

            <Field label="Role" hint="Determines what this user can do.">
              {(a) => (
                <Select {...a} {...form.field("role")}
                  options={[
                    { value: "OPERATOR", label: "Operator — day-to-day entry" },
                    { value: "APPRAISER", label: "Appraiser" },
                    { value: "MANAGER", label: "Manager — can approve loans" },
                    { value: "ADMIN", label: "Admin — full branch control" },
                  ]} />
              )}
            </Field>
          </Grid>

          <Field label="Status">
            <Segmented
              name="status" label="Account status"
              value={form.values.status}
              onChange={(v) => form.set("status", v)}
              options={[{ value: "A", label: "Active" }, { value: "IA", label: "Inactive" }]}
            />
          </Field>

          {form.values.status === "IA" && (
            <Note tone="warn" title="An inactive account cannot sign in.">
              Existing sessions end at their next request.
            </Note>
          )}

          {isEdit && (
            <Note tone="neutral" title="Passwords are not editable here.">
              Use the password reset flow. Passwords are stored as one-way
              hashes and cannot be read back.
            </Note>
          )}
        </Panel>
      </RecordForm>
    </Shell>
  );
}

/* ===========================================================================
   BRANCH
   =========================================================================== */

export function BranchForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const branchId = location.state?.branch_id;
  const isEdit = !!branchId;

  const { guard, isSubmitting } = useSubmitGuard();
  const [loading, setLoading] = useState(isEdit);

  const form = useForm({
    initial: {
      branch_name: "", branch_code: "", email: "", phone: "",
      address: "", city: "", state: "", pincode: "",
    },
    rules: {
      branch_name: required("a branch name"),
      branch_code: required("a branch code"),
      phone,
      email: emailRule,
      pincode,
    },
    onSubmit: (v) => save(v),
  });

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const { data } = await Api.get(`/branch/getBranch/${branchId}`);
        if (data?.data) form.reset({ ...form.values, ...data.data });
      } catch (err) {
        toast.fromError(err, "Could not load this branch");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, isEdit]);

  const save = guard(async (v) => {
    try {
      if (isEdit) {
        await Api.put(`/branch/updateBranch/${branchId}`, v);
        toast.success("Branch updated");
      } else {
        await Api.post("/branch/addBranch", v);
        toast.success("Branch added");
      }
      navigate("/BranchDetails");
      return true;
    } catch (err) {
      toast.fromError(err, "Could not save this branch");
      return false;
    }
  });

  return (
    <Shell>
      <RecordForm
        title={isEdit ? "Edit branch" : "New branch"}
        form={form}
        loading={loading}
        busy={isSubmitting}
        onCancel={() => navigate("/BranchDetails")}
        saveLabel={isEdit ? "Save changes" : "Add branch"}
      >
        <Panel title="Branch">
          <Grid cols={2}>
            <Field label="Name" error={form.errors.branch_name} required>
              {(a) => <Input {...a} {...form.field("branch_name")} autoFocus />}
            </Field>
            <Field
              label="Code"
              error={form.errors.branch_code}
              hint="Appears in every loan and receipt number from this branch."
              required
            >
              {(a) => <Input {...a} className="num" {...form.field("branch_code")} />}
            </Field>
            <Field label="Phone" error={form.errors.phone} required>
              {(a) => <Input {...a} className="num" inputMode="numeric" {...form.field("phone")} />}
            </Field>
            <Field label="Email" error={form.errors.email}>
              {(a) => <Input {...a} type="email" {...form.field("email")} />}
            </Field>
          </Grid>
        </Panel>

        <Panel title="Address">
          <Field label="Street">
            {(a) => <textarea {...a} className="ui-input" rows={2} {...form.field("address")} />}
          </Field>
          <Grid cols={3}>
            <Field label="City">{(a) => <Input {...a} {...form.field("city")} />}</Field>
            <Field label="State">{(a) => <Input {...a} {...form.field("state")} />}</Field>
            <Field label="Pincode" error={form.errors.pincode}>
              {(a) => <Input {...a} className="num" inputMode="numeric" {...form.field("pincode")} />}
            </Field>
          </Grid>
        </Panel>

        {isEdit && (
          <Note tone="warn" title="Changing the branch code affects new records only.">
            Loans and receipts already issued keep the code they were created with.
          </Note>
        )}
      </RecordForm>
    </Shell>
  );
}

export default { CustomerForm, UserForm, BranchForm };
