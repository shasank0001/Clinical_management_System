import { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Activity, LogOut, User } from "lucide-react";

interface LayoutProps {
  children: ReactNode;
  title: string;
  userRole?: "admin" | "room_staff" | "reception";
  userName?: string;
  onLogout?: () => void;
}

export const Layout = ({ children, title, userRole, userName, onLogout }: LayoutProps) => {
  const getRoleColor = (role?: string) => {
    switch (role) {
      case "admin": return "bg-error text-error-foreground";
      case "room_staff": return "bg-primary text-primary-foreground";
      case "reception": return "bg-accent text-accent-foreground";
      default: return "bg-muted text-muted-foreground";
    }
  };

  const getRoleLabel = (role?: string) => {
    switch (role) {
      case "admin": return "Admin";
      case "room_staff": return "Room Staff";
      case "reception": return "Reception";
      default: return role;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card shadow-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary rounded-lg">
                <Activity className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-foreground">MediFlow</h1>
                <p className="text-sm text-muted-foreground">Clinical Management System</p>
              </div>
            </div>
            
            {userRole && userName && (
              <div className="flex items-center gap-3">
                <Card className="px-3 py-2 flex items-center gap-2">
                  <User className="h-4 w-4" />
                  <span className="font-medium">{userName}</span>
                  <span className={`px-2 py-1 text-xs rounded-full ${getRoleColor(userRole)}`}>
                    {getRoleLabel(userRole)}
                  </span>
                </Card>
                {onLogout && (
                  <Button variant="outline" size="sm" onClick={onLogout}>
                    <LogOut className="h-4 w-4 mr-2" />
                    Logout
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <h2 className="text-3xl font-bold text-foreground mb-2">{title}</h2>
        </div>
        {children}
      </main>
    </div>
  );
};