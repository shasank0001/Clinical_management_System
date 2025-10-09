import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layout } from "@/components/Layout";
import { PatientRegistration } from "@/components/PatientRegistration";
import { RoomDashboard } from "@/components/RoomDashboard";
import { ClinicDisplay } from "@/components/ClinicDisplay";
import { AdminDashboard } from "@/components/AdminDashboard";
import { apiRequest } from "@/lib/api";
import { useAuth, type UserRole } from "@/hooks/use-auth";
import { Activity, UserCheck, Stethoscope, Monitor, LogIn, BarChart3 } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type ViewMode = "login" | "signup" | "registration" | "room-dashboard" | "clinic-display" | "admin-dashboard";

const Index = () => {
  const queryClient = useQueryClient();
  const { token, user: currentUser, setAuth, clearAuth } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>("login");
  const [loginForm, setLoginForm] = useState({ email: "", password: "", role: "" });
  const [signupForm, setSignupForm] = useState({ 
    email: "", 
    password: "", 
    confirmPassword: "", 
    fullName: "", 
    role: "", 
    specialty: "" 
  });
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!loginForm.email || !loginForm.password || !loginForm.role) {
      toast({
        title: "Missing Information",
        description: "Please fill in all login fields.",
        variant: "destructive",
      });
      return;
    }

    const selectedRole = loginForm.role as UserRole;

    setIsAuthenticating(true);
    try {
      const loginResponse = await apiRequest<{ access_token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: loginForm.email,
          password: loginForm.password,
        }),
      });

      const accessToken = loginResponse.access_token;
      const user = await apiRequest<{ full_name: string; role: UserRole; is_approved: boolean }>("/auth/me", {
        token: accessToken,
      });

      if (user.role !== selectedRole) {
        toast({
          title: "Role mismatch",
          description: "Selected role does not match your account.",
          variant: "destructive",
        });
        return;
      }

      if (!user.is_approved && user.role !== "admin") {
        toast({
          title: "Pending Approval",
          description: "Your account is awaiting admin approval.",
          variant: "destructive",
        });
        return;
      }

      setAuth(accessToken, { role: user.role, name: user.full_name });

      if (user.role === "reception") {
        setViewMode("registration");
      } else if (user.role === "room_staff") {
        setViewMode("room-dashboard");
      } else if (user.role === "admin") {
        setViewMode("admin-dashboard");
      }

      toast({
        title: "Login Successful",
        description: `Welcome, ${user.full_name}!`,
      });

      setLoginForm({ email: "", password: "", role: "" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to login";
      toast({
        title: "Login Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!signupForm.email || !signupForm.password || !signupForm.fullName || !signupForm.role) {
      toast({
        title: "Missing Information",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    if (signupForm.password !== signupForm.confirmPassword) {
      toast({
        title: "Password Mismatch",
        description: "Passwords do not match.",
        variant: "destructive",
      });
      return;
    }

    if (signupForm.password.length < 6) {
      toast({
        title: "Weak Password",
        description: "Password must be at least 6 characters long.",
        variant: "destructive",
      });
      return;
    }

    // Room staff no longer requires specialty field

    setIsRegistering(true);
    try {
      const registrationPayload = {
        email: signupForm.email,
        password: signupForm.password,
        full_name: signupForm.fullName,
        role: signupForm.role,
        // Room staff doesn't need specialty field anymore
      };

      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify(registrationPayload),
      });

      toast({
        title: "Registration Successful!",
        description: "Your account has been created and is pending admin approval. You will receive email notification once approved.",
      });

      // Clear form and return to login
      setSignupForm({ 
        email: "", 
        password: "", 
        confirmPassword: "", 
        fullName: "", 
        role: "", 
        specialty: "" 
      });
      setViewMode("login");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to register";
      toast({
        title: "Registration Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsRegistering(false);
    }
  };

  const handleLogout = () => {
    clearAuth();
    setViewMode("login");
    setLoginForm({ email: "", password: "", role: "" });
    queryClient.clear();
    toast({
      title: "Logged Out",
      description: "You have been successfully logged out.",
    });
  };

  const renderPublicOptions = () => (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted/20 to-primary/5">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-3 mb-6">
            <div className="p-4 bg-primary rounded-xl shadow-medical">
              <Activity className="h-10 w-10 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-5xl font-bold text-foreground">MediFlow</h1>
              <p className="text-xl text-muted-foreground">Clinical Management System</p>
            </div>
          </div>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Streamline your clinic operations with real-time patient queue management, 
            doctor dashboards, and efficient appointment workflows.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-6xl mx-auto">
          {/* Login/Signup Section */}
          <Card className="shadow-elevated">
            <CardHeader className="bg-gradient-to-r from-primary/10 to-accent/10 rounded-t-lg">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <LogIn className="h-6 w-6 text-primary" />
                  {viewMode === "login" ? "Staff Login" : "New Account"}
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setViewMode(viewMode === "login" ? "signup" : "login");
                    setLoginForm({ email: "", password: "", role: "" });
                    setSignupForm({ email: "", password: "", confirmPassword: "", fullName: "", role: "", specialty: "" });
                  }}
                  disabled={isAuthenticating || isRegistering}
                >
                  {viewMode === "login" ? "Sign Up" : "Login"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {viewMode === "login" ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      value={loginForm.email}
                      onChange={(e) => setLoginForm(prev => ({ ...prev, email: e.target.value }))}
                      placeholder="Enter your email"
                      disabled={isAuthenticating}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      type="password"
                      value={loginForm.password}
                      onChange={(e) => setLoginForm(prev => ({ ...prev, password: e.target.value }))}
                      placeholder="Enter your password"
                      disabled={isAuthenticating}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="role">Role</Label>
                    <Select
                      value={loginForm.role}
                      onValueChange={(value) => setLoginForm(prev => ({ ...prev, role: value }))}
                      disabled={isAuthenticating}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select your role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Administrator</SelectItem>
                        <SelectItem value="room_staff">Room Staff</SelectItem>
                        <SelectItem value="reception">Reception/OPD Staff</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Button type="submit" className="w-full" disabled={isAuthenticating}>
                    <LogIn className="h-4 w-4 mr-2" />
                    {isAuthenticating ? "Logging in..." : "Login"}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="signup-email">Email Address *</Label>
                      <Input
                        id="signup-email"
                        type="email"
                        value={signupForm.email}
                        onChange={(e) => setSignupForm(prev => ({ ...prev, email: e.target.value }))}
                        placeholder="Enter your email"
                        disabled={isRegistering}
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="signup-fullname">Full Name *</Label>
                      <Input
                        id="signup-fullname"
                        type="text"
                        value={signupForm.fullName}
                        onChange={(e) => setSignupForm(prev => ({ ...prev, fullName: e.target.value }))}
                        placeholder="Enter your full name"
                        disabled={isRegistering}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="signup-password">Password *</Label>
                      <Input
                        id="signup-password"
                        type="password"
                        value={signupForm.password}
                        onChange={(e) => setSignupForm(prev => ({ ...prev, password: e.target.value }))}
                        placeholder="Minimum 6 characters"
                        disabled={isRegistering}
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="signup-confirm-password">Confirm Password *</Label>
                      <Input
                        id="signup-confirm-password"
                        type="password"
                        value={signupForm.confirmPassword}
                        onChange={(e) => setSignupForm(prev => ({ ...prev, confirmPassword: e.target.value }))}
                        placeholder="Re-enter password"
                        disabled={isRegistering}
                        required
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="signup-role">Role *</Label>
                    <Select
                      value={signupForm.role}
                      onValueChange={(value) => setSignupForm(prev => ({ ...prev, role: value }))}
                      disabled={isRegistering}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select your role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="room_staff">Room Staff</SelectItem>
                        <SelectItem value="reception">Reception/OPD Staff</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Button type="submit" className="w-full" disabled={isRegistering}>
                    <UserCheck className="h-4 w-4 mr-2" />
                    {isRegistering ? "Creating Account..." : "Create Account"}
                  </Button>

                  <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <p className="text-sm text-amber-800">
                      <strong>Note:</strong> Your account will be created but requires admin approval before you can log in.
                      You'll be notified once your account is approved.
                    </p>
                  </div>
                </form>
              )}

              {viewMode === "login" && (
                <div className="mt-6 p-4 bg-muted rounded-lg">
                  <h4 className="font-semibold mb-2">Demo Credentials:</h4>
                  <div className="text-sm space-y-1 text-muted-foreground">
                    <div>Admin: admin@clinic.com / admin123</div>
                    <div>Doctor: doctor@clinic.com / doctor123</div>
                    <div>Reception: reception@clinic.com / reception123</div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Public Access / Information */}
          <Card className="shadow-elevated">
            <CardHeader className="bg-gradient-to-r from-accent/10 to-primary/10 rounded-t-lg">
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Monitor className="h-6 w-6 text-accent" />
                {viewMode === "signup" ? "Registration Info" : "Public Access"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              {viewMode === "signup" ? (
                <>
                  <p className="text-muted-foreground">
                    Create your staff account to access the MediFlow system.
                  </p>
                  
                  <div className="space-y-3 pt-2">
                    <h4 className="font-semibold">Account Benefits:</h4>
                    <div className="grid grid-cols-1 gap-2">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <UserCheck className="h-4 w-4 text-primary" />
                        Access to patient management tools
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Stethoscope className="h-4 w-4 text-accent" />
                        Real-time queue and appointment tracking
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Activity className="h-4 w-4 text-success" />
                        Streamlined clinic workflow
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <h5 className="font-semibold text-blue-900 mb-2">Registration Process:</h5>
                    <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
                      <li>Fill out the registration form</li>
                      <li>Submit for admin review</li>
                      <li>Wait for approval notification</li>
                      <li>Login with your credentials</li>
                    </ol>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-muted-foreground">
                    View real-time clinic status and patient queue information.
                  </p>
                  
                  <Button 
                    onClick={() => setViewMode("clinic-display")} 
                    variant="outline" 
                    className="w-full"
                  >
                    <Monitor className="h-4 w-4 mr-2" />
                    Clinic Display (Waiting Area)
                  </Button>

                  <div className="space-y-3 pt-4 border-t">
                    <h4 className="font-semibold">Quick Access Features:</h4>
                    <div className="grid grid-cols-1 gap-2">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <UserCheck className="h-4 w-4 text-primary" />
                        Real-time patient queue status
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Stethoscope className="h-4 w-4 text-accent" />
                        Doctor availability updates
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Activity className="h-4 w-4 text-success" />
                        Live clinic announcements
                      </div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );

  if (viewMode === "clinic-display") {
    return <ClinicDisplay />;
  }

  if (!currentUser || viewMode === "signup") {
    return renderPublicOptions();
  }

  const getTitle = () => {
    switch (viewMode) {
      case "registration":
        return "Patient Registration";
      case "room-dashboard":
        return "Room Dashboard";
      case "admin-dashboard":
        return "Admin Console";
      default:
        return "Dashboard";
    }
  };

  const renderContent = () => {
    switch (viewMode) {
      case "registration":
        return <PatientRegistration />;
      case "room-dashboard":
        return <RoomDashboard />;
      case "admin-dashboard":
        return <AdminDashboard />;
      default:
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {currentUser.role === "reception" && (
                  <Button onClick={() => setViewMode("registration")} className="w-full">
                    <UserCheck className="h-4 w-4 mr-2" />
                    Register New Patient
                  </Button>
                )}
                {currentUser.role === "room_staff" && (
                  <Button onClick={() => setViewMode("room-dashboard")} className="w-full">
                    <Stethoscope className="h-4 w-4 mr-2" />
                    View Room Queue
                  </Button>
                )}
                <Button onClick={() => setViewMode("clinic-display")} variant="outline" className="w-full">
                  <Monitor className="h-4 w-4 mr-2" />
                  Clinic Display
                </Button>
                {currentUser.role === "admin" && (
                  <Button onClick={() => setViewMode("admin-dashboard")} variant="secondary" className="w-full">
                    <BarChart3 className="h-4 w-4 mr-2" />
                    View Admin Console
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>System Status</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span>Active Doctors:</span>
                    <span className="font-semibold text-success">2</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Patients in Queue:</span>
                    <span className="font-semibold text-warning">4</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Completed Today:</span>
                    <span className="font-semibold text-primary">12</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        );
    }
  };

  return (
    <Layout 
      title={getTitle()} 
      userRole={currentUser.role} 
      userName={currentUser.name} 
      onLogout={handleLogout}
    >
      {renderContent()}
    </Layout>
  );
};

export default Index;
