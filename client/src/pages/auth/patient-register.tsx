// Patient self-registration wizard: Mobile -> OTP -> Name -> MPIN -> Confirm MPIN (AUTH-002)
import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MerchantName } from "@/components/merchant-name";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ArrowLeft, Phone, Lock, User, AlertCircle, ChevronRight, ChevronLeft, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { MpinKeypad } from "@/components/mpin-keypad";
import { OtpInput } from "@/components/otp-input";

const TOTAL_STEPS = 5;

const patientRegisterSchema = z
  .object({
    mobileNumber: z
      .string()
      .length(10, "Mobile number must be 10 digits")
      .regex(/^\d{10}$/, "Mobile number must contain only digits"),
    otp: z.string().length(6, "OTP must be 6 digits").regex(/^\d{6}$/, "OTP must contain only digits"),
    name: z.string().min(2, "Name is required"),
    mpin: z.string().length(4, "MPIN must be 4 digits").regex(/^\d{4}$/, "MPIN must contain only digits"),
    confirmMpin: z.string().length(4, "MPIN must be 4 digits").regex(/^\d{4}$/, "MPIN must contain only digits"),
  })
  .refine((data) => data.mpin === data.confirmMpin, {
    message: "MPINs don't match",
    path: ["confirmMpin"],
  });

type PatientRegisterData = z.infer<typeof patientRegisterSchema>;

// Parse a fetch Response into { ok, status, body } without throwing (apiRequest throws on non-2xx)
async function callApi(url: string, payload: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  let body: any = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  return { ok: res.ok, status: res.status, body };
}

export default function PatientRegister() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [showMpin, setShowMpin] = useState(false);

  // Step 1/4: already-registered block shown inline with a "Go to Login" action
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);

  // Step 2: OTP digit boxes + resend countdown
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [countdown, setCountdown] = useState(0);
  const [otpError, setOtpError] = useState("");

  const form = useForm<PatientRegisterData>({
    resolver: zodResolver(patientRegisterSchema),
    defaultValues: {
      mobileNumber: "",
      otp: "",
      name: "",
      mpin: "",
      confirmMpin: "",
    },
  });

  // Resend countdown timer (mirrors MobileLoginForm)
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const setOtpValue = (digits: string[]) => {
    setOtpDigits(digits);
    form.setValue("otp", digits.join(""));
    setOtpError("");
  };

  // --- Step 1: request OTP for the entered mobile ---
  const handleRequestOtp = async () => {
    const valid = await form.trigger("mobileNumber");
    if (!valid) return;

    setIsLoading(true);
    setAlreadyRegistered(false);
    try {
      const { ok, status, body } = await callApi("/api/register/request-otp", {
        phone: form.getValues("mobileNumber"),
      });

      if (!ok) {
        if (status === 400 && (body.code === "ALREADY_REGISTERED" || /already registered/i.test(body.message || ""))) {
          setAlreadyRegistered(true);
          return;
        }
        toast({
          title: "Could not send OTP",
          description: body.message || "Please try again",
          variant: "destructive",
        });
        return;
      }

      toast({ title: "OTP Sent!", description: "Check your phone for the verification code" });
      setOtpValue(["", "", "", "", "", ""]);
      setCurrentStep(2);
      setCountdown(60);
    } catch {
      toast({ title: "Error", description: "Something went wrong. Please try again.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  // --- Step 2: resend OTP ---
  const handleResendOtp = async () => {
    setIsLoading(true);
    try {
      const { ok, status, body } = await callApi("/api/register/request-otp", {
        phone: form.getValues("mobileNumber"),
      });
      if (!ok) {
        // Server-side cooldown hit — re-arm the client countdown so the button backs off too
        if (status === 429) setCountdown(60);
        toast({ title: "Could not resend OTP", description: body.message || "Please try again", variant: "destructive" });
        return;
      }
      toast({ title: "OTP Resent!", description: "Check your phone for the new verification code" });
      setOtpValue(["", "", "", "", "", ""]);
      setCountdown(60);
    } catch {
      toast({ title: "Error", description: "Something went wrong. Please try again.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  // --- Step 2: verify OTP, binding the phone to the session ---
  const handleVerifyOtp = async () => {
    const valid = await form.trigger("otp");
    if (!valid) {
      setOtpError("OTP must be 6 digits");
      return;
    }

    setIsLoading(true);
    setOtpError("");
    try {
      const { ok, status, body } = await callApi("/api/register/verify-phone", {
        phone: form.getValues("mobileNumber"),
        otp: form.getValues("otp"),
      });

      if (!ok) {
        if (status === 401) {
          setOtpError("Invalid or expired OTP");
        } else if (status === 429) {
          setOtpError(body.message || "Too many attempts. Please request a new OTP");
        } else {
          setOtpError(body.message || "Failed to verify OTP");
        }
        return;
      }

      toast({ title: "Verified!", description: "Your mobile number has been verified" });
      setCurrentStep(3);
    } catch {
      toast({ title: "Error", description: "Something went wrong. Please try again.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  // --- Step 5: create the account ---
  const handleFinalSubmit = async () => {
    const valid = await form.trigger("confirmMpin");
    if (!valid) return;

    setIsLoading(true);
    try {
      const { ok, status, body } = await callApi("/api/auth/patient/register", {
        name: form.getValues("name"),
        mobileNumber: form.getValues("mobileNumber"),
        mpin: form.getValues("mpin"),
      });

      if (!ok) {
        if (status === 403) {
          toast({
            title: "Verification expired",
            description: "Verification expired — please verify your number again",
            variant: "destructive",
          });
          // Reset wizard back to mobile entry (AUTH-002 Part 5)
          setOtpValue(["", "", "", "", "", ""]);
          form.setValue("mpin", "");
          form.setValue("confirmMpin", "");
          setCountdown(0);
          setCurrentStep(1);
          return;
        }
        toast({
          title: "Registration Failed",
          description: body.message || "Failed to create account",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Registration Successful!",
        description: "Your account has been created. Redirecting to login...",
      });
      setTimeout(() => navigate("/patient-login"), 2000);
    } catch {
      toast({ title: "Error", description: "Something went wrong. Please try again.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  // MPIN keypad handlers (kept from the original 3-step wizard)
  const handleMpinInput = (field: "mpin" | "confirmMpin", digit: string) => {
    const currentValue = form.getValues(field);
    if (currentValue.length < 4) form.setValue(field, currentValue + digit);
  };
  const handleMpinClear = (field: "mpin" | "confirmMpin") => form.setValue(field, "");
  const handleMpinBackspace = (field: "mpin" | "confirmMpin") =>
    form.setValue(field, form.getValues(field).slice(0, -1));

  // Step 4 -> 5 (validate the new MPIN before confirming)
  const goToConfirmMpin = async () => {
    const valid = await form.trigger("mpin");
    if (valid) setCurrentStep(5);
  };

  const stepTitles: Record<number, { title: string; description: string }> = {
    1: { title: "Mobile Number", description: "Enter your 10-digit mobile number to get started" },
    2: { title: "Verify OTP", description: "Enter the 6-digit code sent to your mobile" },
    3: { title: "Your Name", description: "Tell us your full name" },
    4: { title: "Create MPIN", description: "Choose a 4-digit PIN you'll remember" },
    5: { title: "Confirm MPIN", description: "Re-enter your MPIN to confirm" },
  };

  const lockedMobile = (
    <FormItem>
      <FormLabel>Mobile Number</FormLabel>
      <div className="relative">
        <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
        <Input value={form.getValues("mobileNumber")} readOnly disabled className="pl-10 bg-muted" />
      </div>
      <FormDescription>Verified — this will be your login ID</FormDescription>
    </FormItem>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <Link href="/patient-login">
            <Button variant="ghost" size="sm" className="mb-4">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Login
            </Button>
          </Link>

          {/* Progress indicator */}
          <Progress value={(currentStep / TOTAL_STEPS) * 100} className="mb-4" />

          <div className="flex items-center justify-center mb-4">
            <div className="w-16 h-16 bg-blue-500 rounded-full flex items-center justify-center">
              {currentStep === 1 && <Phone className="w-8 h-8 text-white" />}
              {currentStep === 2 && <Lock className="w-8 h-8 text-white" />}
              {currentStep === 3 && <User className="w-8 h-8 text-white" />}
              {(currentStep === 4 || currentStep === 5) && <Lock className="w-8 h-8 text-white" />}
            </div>
          </div>
          <MerchantName size="lg" className="text-center" />
          <CardTitle className="text-2xl text-center">{stepTitles[currentStep].title}</CardTitle>
          <CardDescription className="text-center">{stepTitles[currentStep].description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
              {/* Step 1: Mobile number */}
              {currentStep === 1 && (
                <>
                  <FormField
                    control={form.control}
                    name="mobileNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Mobile Number</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
                            <Input
                              {...field}
                              type="tel"
                              placeholder="10 digit mobile number"
                              className="pl-10"
                              maxLength={10}
                              inputMode="numeric"
                              autoFocus
                              onChange={(e) => {
                                field.onChange(e.target.value.replace(/\D/g, "").slice(0, 10));
                                setAlreadyRegistered(false);
                              }}
                            />
                          </div>
                        </FormControl>
                        <FormDescription>This will be your login ID</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {alreadyRegistered && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription className="space-y-2">
                        <p>This mobile number is already registered. Please login using your MPIN.</p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => navigate("/patient-login")}
                        >
                          Go to Login
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}

                  <Button type="button" className="w-full" onClick={handleRequestOtp} disabled={isLoading}>
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Sending OTP...
                      </>
                    ) : (
                      <>
                        Send OTP
                        <ChevronRight className="w-4 h-4 ml-2" />
                      </>
                    )}
                  </Button>

                  <div className="text-center text-sm mt-4">
                    <span className="text-gray-600">Already have an account? </span>
                    <Link href="/patient-login">
                      <Button variant="link" className="p-0 h-auto font-semibold">
                        Login here
                      </Button>
                    </Link>
                  </div>
                </>
              )}

              {/* Step 2: OTP entry */}
              {currentStep === 2 && (
                <>
                  <FormItem>
                    <FormLabel>Verification Code</FormLabel>
                    <FormControl>
                      <OtpInput digits={otpDigits} onChange={setOtpValue} />
                    </FormControl>
                    {otpError && <p className="text-sm font-medium text-destructive mt-2">{otpError}</p>}
                  </FormItem>

                  {countdown > 0 && (
                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>You can resend OTP in {countdown} seconds</AlertDescription>
                    </Alert>
                  )}

                  <Button
                    type="button"
                    className="w-full"
                    onClick={handleVerifyOtp}
                    disabled={isLoading || form.watch("otp").length !== 6}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      "Verify OTP"
                    )}
                  </Button>

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={handleResendOtp}
                      disabled={countdown > 0 || isLoading}
                    >
                      {countdown > 0 ? `Resend OTP in ${countdown}s` : "Resend OTP"}
                    </Button>
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => {
                        setOtpValue(["", "", "", "", "", ""]);
                        setCountdown(0);
                        setCurrentStep(1);
                      }}
                    >
                      Change mobile number
                    </Button>
                  </div>
                </>
              )}

              {/* Step 3: Full name (mobile locked) */}
              {currentStep === 3 && (
                <>
                  {lockedMobile}

                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Full Name</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <User className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
                            <Input
                              {...field}
                              type="text"
                              placeholder="Enter your full name"
                              className="pl-10"
                              autoFocus
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button
                    type="button"
                    className="w-full"
                    onClick={async () => {
                      if (await form.trigger("name")) setCurrentStep(4);
                    }}
                  >
                    Next
                    <ChevronRight className="w-4 h-4 ml-2" />
                  </Button>
                </>
              )}

              {/* Step 4: Create MPIN */}
              {currentStep === 4 && (
                <>
                  {lockedMobile}

                  <FormField
                    control={form.control}
                    name="mpin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Create Your 4-Digit MPIN</FormLabel>
                        <FormControl>
                          <MpinKeypad
                            value={field.value}
                            placeholder="Enter 4 digits"
                            showToggle
                            reveal={showMpin}
                            onToggleReveal={() => setShowMpin(!showMpin)}
                            onDigit={(d) => handleMpinInput("mpin", d)}
                            onClear={() => handleMpinClear("mpin")}
                            onBackspace={() => handleMpinBackspace("mpin")}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="flex-1" onClick={() => setCurrentStep(3)}>
                      <ChevronLeft className="w-4 h-4 mr-2" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={goToConfirmMpin}
                      disabled={form.watch("mpin").length !== 4}
                    >
                      Next
                      <ChevronRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </>
              )}

              {/* Step 5: Confirm MPIN */}
              {currentStep === 5 && (
                <>
                  <FormField
                    control={form.control}
                    name="confirmMpin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Confirm Your MPIN</FormLabel>
                        <FormControl>
                          <MpinKeypad
                            value={field.value}
                            placeholder="Re-enter 4 digits"
                            onDigit={(d) => handleMpinInput("confirmMpin", d)}
                            onClear={() => handleMpinClear("confirmMpin")}
                            onBackspace={() => handleMpinBackspace("confirmMpin")}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      Remember your MPIN! You'll need it to login to your account.
                    </AlertDescription>
                  </Alert>

                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="flex-1" onClick={() => setCurrentStep(4)}>
                      <ChevronLeft className="w-4 h-4 mr-2" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={handleFinalSubmit}
                      disabled={isLoading || form.watch("confirmMpin").length !== 4}
                    >
                      {isLoading ? "Creating..." : "Create Account"}
                    </Button>
                  </div>
                </>
              )}
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
